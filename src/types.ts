export type OneNotePageMetadata = {
  id: string;
  title: string;
  createdDateTime?: string;
  lastModifiedDateTime?: string;
  contentUrl?: string;
  links?: {
    oneNoteWebUrl?: { href?: string };
    oneNoteClientUrl?: { href?: string };
  };
  parentNotebook?: {
    id?: string;
    displayName?: string;
  };
  parentSection?: {
    id?: string;
    displayName?: string;
  };
};

export type OneNotePage = {
  id: string;
  title: string;
  notebookId: string;
  notebookName: string;
  sectionId: string;
  sectionName: string;
  pageUrl: string;
  lastModifiedTime: string;
  html: string;
};

export type PageChunk = {
  id: string;
  pageId: string;
  chunkOrdinal: number;
  chunkText: string;
  title: string;
  notebook: string;
  section: string;
  pageUrl: string;
  lastModifiedTime: string;
  sourceType: "onenote";
  contentHash: string;
  allowedGroupIds: string[];
};

export type IndexedChunk = PageChunk & {
  embedding: number[];
};

export type SearchHit = {
  id: string;
  title: string;
  notebook: string;
  section: string;
  pageUrl: string;
  chunkText: string;
  score?: number;
};

export type RagAnswer = {
  answer: string;
  citations: SearchHit[];
  confidence: "grounded" | "weak";
};
