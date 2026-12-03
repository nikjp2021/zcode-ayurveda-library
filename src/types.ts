export interface ZoteroItem {
  key: string;
  version: number;
  itemType: string;
  title: string;
  creators?: Array<{
    creatorType: string;
    firstName?: string;
    lastName?: string;
    name?: string;
  }>;
  abstractNote?: string;
  date?: string;
  year?: number;
  url?: string;
  tags?: Array<{ tag: string; type?: number }>;
  collections?: string[];
  DOI?: string;
  ISBN?: string;
  ISSN?: string;
  pages?: string;
  publicationTitle?: string;
  publisher?: string;
  volume?: string;
  issue?: string;
  dateAdded?: string;
  dateModified?: string;
}

export interface EmbeddedItem {
  id: string;
  zoteroKey: string;
  title: string;
  content: string;
  abstract?: string;
  embedding?: number[];
  metadata: {
    authors: string[];
    publicationDate?: string;
    year?: number;
    tags: string[];
    itemType: string;
    url?: string;
    doi?: string;
    publication?: string;
    volume?: string;
    issue?: string;
    pages?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface SearchResult {
  item: EmbeddedItem;
  score: number;
  distance?: number;
  matchType: 'semantic' | 'keyword' | 'hybrid';
}

export interface SearchIndex {
  items: EmbeddedItem[];
  index: {
    id: string;
    title: string;
    abstract: string;
    authors: string;
    tags: string;
    content: string;
  }[];
  metadata: {
    totalItems: number;
    generatedAt: string;
    version: string;
  };
}

export interface FlexSearchIndex {
  items: Record<string, EmbeddedItem>;
  index: any;
}

export type ItemType = 
  | 'journalArticle'
  | 'book'
  | 'bookSection'
  | 'conferencePaper'
  | 'report'
  | 'thesis'
  | 'webpage'
  | 'document';
