export interface ImageResizeBox {
    top: number;
    left: number;
    width: number;
    height: number;
}

export interface ImageValue {
    src: string;
    alt: string;
    width: string;
    height: string;
}

export interface ImageDeleteInfo {
    src: string;
    alt: string;
    width: number;
    height: number;
}

/** A picture a host answers with when the author asks for one in the image panel. */
export interface ImagePick {
    src: string;
    alt?: string;
    /** In pixels. */
    width?: number;
    /** In pixels. */
    height?: number;
}

/** Asks the host for a picture. Nothing (`null` or `undefined`) leaves the panel open. */
export type ImagePicker = () => Promise<ImagePick | null | undefined>;

export type ImagesDeleteHandler = (image: ImageDeleteInfo) => void | Promise<void>;

export type ImageAlignment = 'alignleft' | 'aligncenter' | 'alignright';
export type ImageResizeHandle = 'north-west' | 'north-east' | 'south-west' | 'south-east';
