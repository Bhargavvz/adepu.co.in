import { type Content, EditorContent, mergeAttributes, Node, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useEffect, useState } from 'react'
import { imageUrl } from '@/shared/images'
import type { Photo, RichText as Value } from '@/shared/schemas'
import { PhotoPicker } from './PhotoPicker'

/** A family photo inside a story. It stores the photo's path, never an outside address. */
const FamilyPhoto = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({
    path: { default: '' },
    w: { default: 0 },
    h: { default: 0 },
    alt: { default: '' },
  }),
  parseHTML: () => [{ tag: 'img[data-path]' }],
  renderHTML({ node, HTMLAttributes }) {
    const { path, w, alt } = node.attrs as { path: string; w: number; alt: string }
    return [
      'img',
      mergeAttributes(HTMLAttributes, { 'data-path': path, src: path ? imageUrl(path, w) : '', alt }),
    ]
  },
})

export function RichText({
  value,
  onChange,
  label,
}: {
  value: Value
  onChange: (value: Value) => void
  label: string
}) {
  const [picking, setPicking] = useState(false)
  const editor = useEditor({
    // Tiptap would add a <style> tag, which the content security policy blocks. The rules are in admin.css.
    injectCSS: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        link: { openOnClick: false },
      }),
      FamilyPhoto,
    ],
    content: value as Content,
    editorProps: {
      attributes: {
        class: 'input min-h-72 space-y-4',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
      },
    },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? null : (editor.getJSON() as Value)),
  })

  // Restoring an older version replaces the value from outside.
  useEffect(() => {
    if (editor && JSON.stringify(editor.getJSON()) !== JSON.stringify(value) && !editor.isFocused) {
      editor.commands.setContent(value as Content, { emitUpdate: false })
    }
  }, [editor, value])

  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive('bold'),
      italic: editor?.isActive('italic'),
      h2: editor?.isActive('heading', { level: 2 }),
      quote: editor?.isActive('blockquote'),
      list: editor?.isActive('bulletList'),
      link: editor?.isActive('link'),
    }),
  })
  if (!editor) return null

  const tools: [string, boolean | undefined, () => void][] = [
    ['Bold', state?.bold, () => editor.chain().focus().toggleBold().run()],
    ['Italic', state?.italic, () => editor.chain().focus().toggleItalic().run()],
    ['Heading', state?.h2, () => editor.chain().focus().toggleHeading({ level: 2 }).run()],
    ['Pull quote', state?.quote, () => editor.chain().focus().toggleBlockquote().run()],
    ['List', state?.list, () => editor.chain().focus().toggleBulletList().run()],
    [
      'Link',
      state?.link,
      () => {
        if (state?.link) {
          editor.chain().focus().unsetLink().run()
          return
        }
        const href = window.prompt('Web address, starting with https:// or /')
        if (href && /^(https?:\/\/|\/)/.test(href)) editor.chain().focus().setLink({ href }).run()
      },
    ],
    ['Photo', undefined, () => setPicking(true)],
  ]
  const insert = (photo: Photo) => {
    editor
      .chain()
      .focus()
      .insertContent({ type: 'image', attrs: { path: photo.path, w: photo.w, h: photo.h, alt: '' } })
      .run()
    setPicking(false)
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1" role="toolbar" aria-label={`${label}: formatting`}>
        {tools.map(([name, on, action]) => (
          <button key={name} type="button" className="chip" aria-pressed={on} onClick={action}>
            {name}
          </button>
        ))}
      </div>
      <EditorContent editor={editor} />
      {picking && <PhotoPicker onPick={insert} onClose={() => setPicking(false)} />}
    </div>
  )
}
