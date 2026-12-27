export type TestCollection = string;

export interface TestCollectionCover {
  collection: TestCollection;
  label: string;
  imageUrl: string | null;
  updatedAt: string | null;
}
