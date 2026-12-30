declare module "jpeg-js" {
  export interface BufferRet {
    data: Uint8Array;
    width: number;
    height: number;
  }

  export interface RawImageData<T> {
    data: T;
    width: number;
    height: number;
  }

  export function encode(
    imgData: RawImageData<ArrayLike<number>>,
    quality?: number,
  ): BufferRet;

  export function decode(
    jpegData: Uint8Array,
    opts?: { useTArray?: boolean; formatAsRGBA?: boolean },
  ): BufferRet;
}
