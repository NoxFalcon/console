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
}

const props = withDefaults(defineProps<Props>(), {
  completions: () => [],
  readonly: false,
  placeholder: '',
  minHeight: '320px',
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
    },
    '.cm-scroller': {
      fontFamily:
        "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace",
      lineHeight: '1.6',
      minHeight,
    },
    '.cm-gutters': {
      backgroundColor: '#fafafa',
      color: '#9ca3af',
      borderRight: '1px solid #e5e7eb',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#f3f4f6',
      color: '#374151',
    },
    '.cm-activeLine': {
      backgroundColor: '#f9fafb',
    },
    '&.cm-focused': {
      outline: 'none',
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
  <div ref="containerRef" class="script-editor-shell" />
</template>

<style scoped>
.script-editor-shell {
  width: 100%;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  overflow: hidden;
  background-color: #ffffff;
}

.script-editor-shell:focus-within {
  border-color: #2563eb;
}
</style>
