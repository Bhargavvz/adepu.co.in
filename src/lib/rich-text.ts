import { imageUrl } from '@/shared/images'
import type { RichText } from '@/shared/schemas'

interface Node {
  type?: unknown
  text?: unknown
  attrs?: Record<string, unknown>
  marks?: { type?: unknown; attrs?: Record<string, unknown> }[]
  content?: Node[]
}

const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
const BLOCKS: Record<string, string> = {
  paragraph: 'p',
  blockquote: 'blockquote',
  bulletList: 'ul',
  orderedList: 'ol',
  listItem: 'li',
}
const MARKS: Record<string, string> = { bold: 'strong', italic: 'em', underline: 'u', strike: 's' }

function inline(node: Node): string {
  let html = escapeHtml(node.text)
  for (const mark of node.marks ?? []) {
    const tag = MARKS[String(mark.type)]
    if (tag) html = `<${tag}>${html}</${tag}>`
    const href = String(mark.attrs?.href ?? '')
    if (mark.type === 'link' && /^(?:https?:\/\/|\/(?!\/))/.test(href)) {
      html = `<a class="link" href="${escapeHtml(href)}" rel="noopener">${html}</a>`
    }
  }
  return html
}

function render(node: Node): string {
  const inner = () => (node.content ?? []).map(render).join('')
  if (node.type === 'text') return inline(node)
  if (node.type === 'hardBreak') return '<br>'
  if (node.type === 'horizontalRule') return '<hr>'
  if (node.type === 'heading') return node.attrs?.level === 3 ? `<h3>${inner()}</h3>` : `<h2>${inner()}</h2>`
  if (node.type === 'image' && /^media\/[\w-]+$/.test(String(node.attrs?.path))) {
    const { path, w, h, alt } = node.attrs ?? {}
    const [width, height] = [Number(w) || 960, Number(h) || 720]
    return `<figure class="print"><img src="${escapeHtml(imageUrl(String(path), width))}" alt="${escapeHtml(alt)}" width="${width}" height="${height}" loading="lazy"></figure>`
  }
  const tag = BLOCKS[String(node.type)]
  // Unknown nodes lose their wrapper and keep their text, so nothing unexpected reaches the page.
  return tag ? `<${tag}>${inner()}</${tag}>` : inner()
}

/** Tiptap JSON to HTML. Only the tags above can come out, and all text is escaped. */
export const richTextToHtml = (doc: RichText): string => (doc ? render(doc as Node) : '')

export const richTextToPlain = (doc: RichText): string => {
  const walk = (node: Node): string =>
    node.type === 'text'
      ? String(node.text ?? '')
      : (node.content ?? []).map(walk).join(node.type === 'doc' ? '\n' : '')
  return doc ? walk(doc as Node).trim() : ''
}
