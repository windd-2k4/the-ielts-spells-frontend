export type TestCollection = "INTENSIVE" | "FREE" | "VOL";

export interface TestCollectionCover {
  collection: TestCollection;
  imageUrl: string;
  updatedAt: string;
}
