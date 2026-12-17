<script setup lang="ts">
import {
  autocompletion,
  completionKeymap,
  snippetCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import {
  bracketMatching,
  defaultHighlightStyle,
  indentOnInput,
  StreamLanguage,
  syntaxHighlighting,
} from '@codemirror/language'
import { groovy } from '@codemirror/legacy-modes/mode/groovy'
import { Compartment, EditorState } from '@codemirror/state'
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder as placeholderExt,
} from '@codemirror/view'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PipelineDslCompletion } from '../../api/pipeline'

interface Props {
  modelValue: string
  completions?: PipelineDslCompletion[]
  readonly?: boolean
  placeholder?: string
  minHeight?: string
  error?: string
}

const props = withDefaults(defineProps<Props>(), {
  completions: () => [],
  readonly: false,
  placeholder: '',
  minHeight: '320px',
  error: '',
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const containerRef = ref<HTMLDivElement | null>(null)
const readonlyCompartment = new Compartment()
const completionCompartment = new Compartment()
let editorView: EditorView | null = null

/**
 * 将后端下发的 DSL 补全项列表转换为 CodeMirror 补全数据源。
 *
 * @param items 后端返回的 DSL 补全项
 * @return CodeMirror 补全扩展
 */
function buildCompletionExtension(items: PipelineDslCompletion[]) {
  const options: Completion[] = items.map((item) =>
    snippetCompletion(item.insertText, {
      label: item.label,
      type: item.kind === 'block' ? 'keyword' : 'function',
      detail: item.detail,
      info: item.documentation,
    }),
  )

  const dslSource = (context: CompletionContext): CompletionResult | null => {
    const word = context.matchBefore(/[a-zA-Z_]\w*/)
    if (!word && !context.explicit) {
      return null
    }
    return {
      from: word ? word.from : context.pos,
      options,
    }
  }

  return autocompletion({
    override: [dslSource],
    activateOnTyping: true,
  })
}

/**
 * 构建对齐控制台浅色风格的 CodeMirror 编辑器主题。
 *
 * @param minHeight 编辑器最小高度 CSS 值
 * @return CodeMirror 主题扩展
 */
function buildTheme(minHeight: string) {
  return EditorView.theme({
    '&': {
      minHeight,
      fontSize: '13px',
      backgroundColor: '#ffffff',
      color: '#111827',
      borderRadius: '8px',
    },
    '.cm-scroller': {
      fontFamily:
        "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace",
      lineHeight: '1.6',
      minHeight,
    },
    '.cm-content': {
      padding: '10px 0',
    },
    '.cm-line': {
      padding: '0 12px',
    },
    '.cm-gutters': {
      backgroundColor: '#fafafa',
      color: '#9ca3af',
      borderRight: '1px solid #e5e7eb',
      borderTopLeftRadius: '8px',
      borderBottomLeftRadius: '8px',
      paddingRight: '4px',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#f3f4f6',
      color: '#374151',
    },
    '.cm-activeLine': {
      backgroundColor: '#f9fafb',
    },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
      backgroundColor: 'rgba(37, 99, 235, 0.14)',
    },
    '.cm-matchingBracket': {
      backgroundColor: 'rgba(37, 99, 235, 0.12)',
      outline: '1px solid rgba(37, 99, 235, 0.35)',
      borderRadius: '2px',
    },
    '&.cm-focused': {
      outline: 'none',
    },
    '.cm-tooltip': {
      border: '1px solid #e5e7eb',
      borderRadius: '8px',
      backgroundColor: '#ffffff',
      boxShadow: '0 8px 24px rgba(17, 24, 39, 0.08), 0 2px 6px rgba(17, 24, 39, 0.04)',
      overflow: 'visible',
    },
    '.cm-tooltip-autocomplete > ul': {
      fontFamily:
        "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace",
      fontSize: '12.5px',
      padding: '4px',
      maxHeight: '220px',
      borderRadius: '8px',
    },
    '.cm-tooltip-autocomplete > ul > li': {
      padding: '5px 10px',
      borderRadius: '6px',
      color: '#111827',
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
    },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: '#eff6ff',
      color: '#1d4ed8',
    },
    '.cm-completionIcon': {
      opacity: '0.75',
      paddingRight: '4px',
    },
    '.cm-completionMatchedText': {
      textDecoration: 'none',
      fontWeight: '600',
      color: '#2563eb',
    },
    '.cm-completionDetail': {
      marginLeft: 'auto',
      paddingLeft: '12px',
      fontStyle: 'normal',
      fontSize: '12px',
      color: '#6b7280',
    },
    '.cm-tooltip-autocomplete > ul > li[aria-selected] .cm-completionDetail': {
      color: '#3b82f6',
    },
    '.cm-completionInfo': {
      padding: '8px 12px',
      fontSize: '12px',
      lineHeight: '1.5',
      color: '#374151',
      backgroundColor: '#ffffff',
      border: '1px solid #e5e7eb',
      borderRadius: '8px',
      boxShadow: '0 8px 24px rgba(17, 24, 39, 0.08)',
      marginLeft: '6px',
      maxWidth: '300px',
    },
  })
}

onMounted(() => {
  if (!containerRef.value) return

  const state = EditorState.create({
    doc: props.modelValue,
    extensions: [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightActiveLine(),
      history(),
      indentOnInput(),
      bracketMatching(),
      StreamLanguage.define(groovy),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      completionCompartment.of(buildCompletionExtension(props.completions)),
      keymap.of([...completionKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
      readonlyCompartment.of(EditorState.readOnly.of(props.readonly)),
      ...(props.placeholder ? [placeholderExt(props.placeholder)] : []),
      buildTheme(props.minHeight),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          emit('update:modelValue', update.state.doc.toString())
        }
      }),
    ],
  })

  editorView = new EditorView({
    state,
    parent: containerRef.value,
  })
})

watch(
  () => props.modelValue,
  (nextValue) => {
    if (!editorView) return
    const current = editorView.state.doc.toString()
    if (nextValue === current) return

    editorView.dispatch({
      changes: { from: 0, to: current.length, insert: nextValue },
    })
  },
)

watch(
  () => props.completions,
  (nextCompletions) => {
    if (!editorView) return
    editorView.dispatch({
      effects: completionCompartment.reconfigure(buildCompletionExtension(nextCompletions)),
    })
  },
  { deep: true },
)

watch(
  () => props.readonly,
  (isReadonly) => {
    if (!editorView) return
    editorView.dispatch({
      effects: readonlyCompartment.reconfigure(EditorState.readOnly.of(isReadonly)),
    })
  },
)

onBeforeUnmount(() => {
  editorView?.destroy()
  editorView = null
})
</script>

<template>
  <div class="script-editor-shell" :class="{ 'has-error': Boolean(error) }">
    <div ref="containerRef" class="script-editor-canvas" />
    <div v-if="error" class="script-editor-error" role="alert">
      <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
        <path
          d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 3.25a.75.75 0 0 1 .75.75v3.25a.75.75 0 0 1-1.5 0V5A.75.75 0 0 1 8 4.25Zm0 7.5a.875.875 0 1 1 0-1.75.875.875 0 0 1 0 1.75Z"
        />
      </svg>
      <span>{{ error }}</span>
    </div>
  </div>
</template>

<style scoped>
.script-editor-shell {
  width: 100%;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background-color: #ffffff;
  transition:
    border-color 120ms ease-out,
    box-shadow 120ms ease-out;
}

.script-editor-shell:focus-within {
  border-color: #2563eb;
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
}

.script-editor-shell.has-error {
  border-color: #f87171;
}

.script-editor-shell.has-error:focus-within {
  border-color: #dc2626;
  box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.1);
}

.script-editor-error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 12px;
  border-top: 1px solid #fecaca;
  border-bottom-left-radius: 7px;
  border-bottom-right-radius: 7px;
  background-color: #fef2f2;
  color: #b91c1c;
  font-size: 12.5px;
  line-height: 1.45;
  text-align: left;
}

.script-editor-error svg {
  margin-top: 2px;
  color: #dc2626;
  flex-shrink: 0;
}
</style>
