export type EditorDialogName =
    | 'link'
    | 'media'
    | 'table'
    | 'special-character'
    | 'emoji'
    | 'source'
    | 'preview'
    | 'find-replace'
    | 'shortcuts'
    | 'about'
    | 'word-count'
    | 'table-properties'
    | 'cell-properties'
    | 'image-properties'
    | 'templates';
export interface LinkValue {
    url: string;
    text: string;
    title: string;
    target: '_self' | '_blank';
}
export interface MediaValue {
    type: 'video' | 'audio' | 'iframe';
    src: string;
    width: string;
    height: string;
    poster: string;
}

export interface CellPropertiesValue {
    target: 'cell' | 'first-row';
    cellType: 'td' | 'th';
    scope: '' | 'row' | 'col';
    horizontalAlign: '' | 'left' | 'center' | 'right';
    verticalAlign: '' | 'top' | 'middle' | 'bottom';
}

/** An image's alt text and size. A size left empty is taken off the image. */
export interface ImagePropertiesValue {
    alt: string;
    width: string;
    height: string;
}

export type TablePropertiesValue = {
    width: string;
    cellPadding: string;
    borderWidth: string;
    borderStyle: string;
    borderColor: string;
    backgroundColor: string;
    alignment: string;
};

export interface EditorDialogsProps {
    dialog: EditorDialogName | null;
    dialogMode: 'forecolor' | 'backcolor' | null;
    config: ResolvedEditorInit;
    linkInitial: LinkValue;
    html: string;
    previewHtml: string;
    sourceCodeEditable: boolean;
    root: HTMLElement | null;
    wordCountData: WordCountData;
    cellPropertiesInitial: CellPropertiesValue;
    tablePropertiesInitial: TablePropertiesValue;
    imagePropertiesInitial: ImagePropertiesValue;
    /** The element a small edit opens at, as a popin. */
    popinAnchor: HTMLElement | null;
    /** Where a large task opens as a drawer, beside the content; `null` opens it as a modal. */
    drawerHost: HTMLElement | null;
}

export interface EditorDialogsEmits {
    close: [];
    saveLink: [value: LinkValue];
    unlink: [];
    saveMedia: [value: MediaValue];
    saveTable: [rows: number, columns: number];
    selectCharacter: [value: string];
    saveSource: [value: string];
    changed: [];
    saveTableProperties: [values: Record<string, string>];
    saveCellProperties: [values: CellPropertiesValue];
    saveImageProperties: [values: ImagePropertiesValue];
    selectColor: [color: string];
    insertTemplate: [item: EditorTemplateItem];
}
import type { ResolvedEditorInit } from './config';
import type { WordCountData } from './count';
import type { EditorTemplateItem } from './template';
