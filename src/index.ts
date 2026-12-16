import './styles/editor.css';
import './styles/toolbar.css';
import './styles/menus.css';
import './styles/dialogs.css';
import './styles/mentions.css';
import './styles/image-resize.css';
import './styles/image-upload.css';
import './styles/merge-tags.css';
import './styles/templates.css';
import './styles/bulma-parts.css';
import './styles/theme.css';

export { default as Editor } from './components/Editor.vue';
export { defaultEditorConfig } from './config/defaultConfig';
export { EDITOR_PRESETS, type EditorPresetDefinition } from './config/presets';
export { sanitizeHtml } from './utils/sanitizer';
export { DEFAULT_UPLOAD_FIELD_NAME, readUploadResponse } from './utils/uploadContract';
export type { UploadRefusal, UploadSuccess } from './utils/uploadContract';
export type {
    EditorEmits,
    EditorInit,
    EditorInstance,
    EditorMenuName,
    EditorPluginName,
    EditorProps,
    EditorToolbarGroup,
    ImageBlobInfo,
    ImageDeleteInfo,
    ImagePick,
    ImagePicker,
    ImagesDeleteHandler,
    ImagesUploadHandler,
    MentionConfig,
    MentionItem,
    MentionRemoveEvent,
    MentionSearchEvent,
    MentionSelectEvent,
    MergeTagConfig,
    MergeTagItem,
    MergeTagRemoveEvent,
    MergeTagSelectEvent,
    EditorTemplateItem,
    EditorTemplatesConfig,
    TemplateInsertEvent,
} from './types';
