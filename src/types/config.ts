import type { BulmaPart } from '../doc/schema';

export type EditorMenuName =
    | 'file'
    | 'edit'
    | 'view'
    | 'insert'
    | 'merge-tags'
    | 'templates'
    | 'format'
    | 'tools'
    | 'table'
    | 'help';
export type EditorPluginName =
    | 'history'
    | 'formatting'
    | 'lists'
    | 'link'
    | 'image'
    | 'media'
    | 'table'
    | 'code'
    | 'preview'
    | 'fullscreen'
    | 'find-replace'
    | 'special-character'
    | 'emoji'
    | 'horizontal-rule'
    | 'anchor'
    | 'merge-tags'
    | 'templates'
    | 'date-time';

export interface FontFamilyOption {
    label: string;
    value: string;
}
export interface FontSizeOption {
    label: string;
    value: string;
}
export interface LineHeightOption {
    label: string;
    value: string;
}
export interface BlockFormatOption {
    label: string;
    value: 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'pre' | 'blockquote';
}
export interface DateTimeFormatOption {
    label: string;
    type: 'date' | 'time';
    format?: 'iso-date';
    options?: Intl.DateTimeFormatOptions;
}

import type { ImagesUploadHandler } from './upload';
import type { ImagePicker, ImagesDeleteHandler } from './image';
import type { MentionConfig, ResolvedMentionConfig } from './mention';
import type { MergeTagConfig, ResolvedMergeTagConfig } from './mergeTag';
import type { EditorTemplatesConfig, ResolvedEditorTemplatesConfig } from './template';
import type { EditorToolbarGroup } from './toolbar';

/**
 * The frame drawn around the content. `classic` has the menubar, toolbar and status bar.
 * `compact` has the toolbar only, with its overflow. `inline` has no frame: its toolbar
 * pops in at a selection in the content. `panel` is `classic` with the settings panel
 * kept beside the content.
 */
export type EditorLayout = 'classic' | 'compact' | 'inline' | 'panel';

/**
 * What the editor is for. A preset names the toolbar, the menus, the plugins and, for
 * `comment`, the layout; each of those given in init wins over it.
 */
export type EditorPreset = 'comment' | 'post' | 'page' | 'email';

export interface EditorInit {
    /** What the editor is for. Default none: the toolbar, menus and plugins of 1.10.0. */
    preset?: EditorPreset;
    /** The frame drawn around the content. Default `'classic'`. */
    layout?: EditorLayout;
    height?: number | string;
    minHeight?: number | string;
    maxHeight?: number | string;
    width?: number | string;
    placeholder?: string;
    menubar?: boolean | EditorMenuName[];
    toolbar?: boolean | string | EditorToolbarGroup[];
    statusbar?: boolean;
    branding?: boolean;
    promotion?: boolean;
    resize?: boolean;
    readonly?: boolean;
    sourceCodeEditable?: boolean;
    autofocus?: boolean;
    spellcheck?: boolean;
    direction?: 'ltr' | 'rtl';
    contentStyle?: string;
    contentClass?: string;
    fontFamilyFormats?: FontFamilyOption[];
    fontSizeFormats?: FontSizeOption[];
    lineHeightFormats?: LineHeightOption[];
    blockFormats?: BlockFormatOption[];
    textColors?: string[];
    backgroundColors?: string[];
    plugins?: EditorPluginName[];
    acceptedFormats?: string[];
    maxImageSize?: number;
    uploadFieldName?: string;
    uploadHeaders?: Record<string, string>;
    uploadCredentials?: RequestCredentials;
    imagesUploadUrl?: string;
    imagesUploadHandler?: ImagesUploadHandler;
    imagesDeleteHandler?: ImagesDeleteHandler;
    /**
     * Lets the author choose one of the host's own pictures in the image panel. The
     * panel calls it when the author picks "Choose a picture"; it answers with the
     * picture, or with nothing to leave the panel as it was. The address passes the
     * rules of a typed one. Default: none, and the choice is not drawn.
     */
    imagePicker?: ImagePicker;
    resolveUploadedImageUrl?: (response: unknown) => string | Promise<string>;
    automaticUploads?: boolean;
    pasteImages?: boolean;
    imageFilePicker?: boolean;
    imageUrlInput?: boolean;
    imageResize?: boolean;
    imageDefaultWidth?: number;
    sanitize?: boolean;
    allowedTags?: string[];
    allowedAttributes?: Record<string, string[]>;
    relativeUrls?: boolean;
    /**
     * Whether "Upload from URL" in the image panel takes a data image. Default `true`.
     * A site that keeps its files under a media path sets it to `false`, together with
     * `allowDataImages: false` in the limits of the document.
     */
    allowDataImages?: boolean;
    removeScriptHost?: boolean;
    convertUrls?: boolean;
    dateFormats?: DateTimeFormatOption[];
    timeFormats?: DateTimeFormatOption[];
    tableGridSize?: number;
    helpShortcutText?: string;
    /**
     * The Bulma parts the toolbar's Bulma menu inserts: `true` for all seven, or a list of
     * their names. With it set, a settings panel shows for the part at the caret. The
     * package ships no Bulma CSS: the page loads it. Default `false`.
     */
    bulmaParts?: boolean | BulmaPart[];
    /**
     * Quick actions for the title, paragraph, list or link at the caret: in a bar at the
     * element (`'floating'`) or between the toolbar and the content (`'static'`).
     * Default `false`.
     */
    quickActions?: false | 'floating' | 'static';
    mentions?: boolean | MentionConfig;
    mergeTags?: boolean | MergeTagConfig;
    templates?: boolean | EditorTemplatesConfig;
    content_style?: string;
    font_family_formats?: FontFamilyOption[];
    font_size_formats?: FontSizeOption[];
    line_height_formats?: LineHeightOption[];
    images_upload_url?: string;
    images_upload_handler?: ImagesUploadHandler;
    images_delete_handler?: ImagesDeleteHandler;
    image_picker?: ImagePicker;
    automatic_uploads?: boolean;
    relative_urls?: boolean;
    remove_script_host?: boolean;
    convert_urls?: boolean;
}

export type ResolvedEditorInit = Required<
    Omit<
        EditorInit,
        | 'preset'
        | 'height'
        | 'maxHeight'
        | 'width'
        | 'imagesUploadUrl'
        | 'imagesUploadHandler'
        | 'imagesDeleteHandler'
        | 'imagePicker'
        | 'resolveUploadedImageUrl'
        | 'mentions'
        | 'mergeTags'
        | 'templates'
        | 'content_style'
        | 'font_family_formats'
        | 'font_size_formats'
        | 'line_height_formats'
        | 'images_upload_url'
        | 'images_upload_handler'
        | 'images_delete_handler'
        | 'image_picker'
        | 'automatic_uploads'
        | 'relative_urls'
        | 'remove_script_host'
        | 'convert_urls'
    >
> &
    Pick<
        EditorInit,
        | 'preset'
        | 'height'
        | 'maxHeight'
        | 'width'
        | 'imagesUploadUrl'
        | 'imagesUploadHandler'
        | 'imagesDeleteHandler'
        | 'imagePicker'
        | 'resolveUploadedImageUrl'
    > & {
        mentions: ResolvedMentionConfig;
        mergeTags: ResolvedMergeTagConfig;
        templates: ResolvedEditorTemplatesConfig;
    };
