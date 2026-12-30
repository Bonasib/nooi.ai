/** the layers a rebuilt film can be taken apart into: how the scene moves (the first three), and what things are made of. A stroke keeps its place in this list: add only at the end. */
export const PAINT_PARTS = ["backdrop", "moving", "light", "skin", "hair", "cloth", "metal", "glass", "stone", "wood", "fire", "water", "plant", "thing"] as const;
