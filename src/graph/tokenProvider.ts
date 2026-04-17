import { promises as fs } from "node:fs";
import path from "node:path";
import {
  AccountInfo,
  AuthenticationResult,
  Configuration,
  PublicClientApplication,
  TokenCacheContext
} from "@azure/msal-node";
import { AppConfig } from "../config.js";
import { logger } from "../logger.js";

export class GraphTokenProvider {
  private readonly app: PublicClientApplication;
  private readonly cachePath: string;
  private account?: AccountInfo;

  constructor(private readonly config: AppConfig["microsoft"]) {
    const msalConfig: Configuration = {
      auth: {
        clientId: config.clientId,
        authority: `https://login.microsoftonline.com/${config.tenantId}`
      },
      cache: {
        cachePlugin: {
          beforeCacheAccess: async (context: TokenCacheContext) => {
            await fs.mkdir(path.dirname(this.cachePath), { recursive: true });
            try {
              context.tokenCache.deserialize(await fs.readFile(this.cachePath, "utf8"));
            } catch (error) {
              if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
                throw error;
              }
            }
          },
          afterCacheAccess: async (context: TokenCacheContext) => {
            if (context.cacheHasChanged) {
              await fs.mkdir(path.dirname(this.cachePath), { recursive: true });
              await fs.writeFile(this.cachePath, context.tokenCache.serialize(), { mode: 0o600 });
            }
          }
        }
      }
    };

    this.cachePath = config.graphTokenCachePath;
    this.app = new PublicClientApplication(msalConfig);
  }

  async getAccessToken(): Promise<string> {
    const account = await this.getAccount();
    if (account) {
      try {
        const result = await this.app.acquireTokenSilent({
          account,
          scopes: this.config.graphScopes
        });
        if (result?.accessToken) {
          return result.accessToken;
        }
      } catch (error) {
        logger.warn({ error }, "Silent Graph token acquisition failed; falling back to device code");
      }
    }

    const result = await this.acquireByDeviceCode();
    this.account = result.account ?? undefined;
    return result.accessToken;
  }

  async primeDeviceCodeAuth(): Promise<void> {
    const result = await this.acquireByDeviceCode();
    this.account = result.account ?? undefined;
  }

  private async getAccount(): Promise<AccountInfo | undefined> {
    if (this.account) {
      return this.account;
    }
    const accounts = await this.app.getTokenCache().getAllAccounts();
    this.account = accounts[0];
    return this.account;
  }

  private async acquireByDeviceCode(): Promise<AuthenticationResult> {
    const result = await this.app.acquireTokenByDeviceCode({
      scopes: this.config.graphScopes,
      deviceCodeCallback: (response) => {
        logger.info({ message: response.message }, "Complete Microsoft Graph device-code sign-in");
        console.info(response.message);
      }
    });

    if (!result?.accessToken) {
      throw new Error("Microsoft Graph device-code authentication did not return an access token.");
    }

    return result;
  }
}
