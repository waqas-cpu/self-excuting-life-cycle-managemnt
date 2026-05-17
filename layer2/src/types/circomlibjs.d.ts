declare module "circomlibjs" {
  export function buildPoseidon(): Promise<
    ((inputs: bigint[]) => Uint8Array) & {
      F: { e: (n: bigint) => unknown; toObject: (h: Uint8Array) => bigint };
    }
  >;
}
