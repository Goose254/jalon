/*
 * Nœud en ligne que l'on insère par un caractère déclencheur (`@` pour une personne, `#` pour un ticket).
 * Le nœud est atomique et ne porte que les attributs du schéma partagé : ni identifiant générique ni réglage
 * de déclencheur, que le serveur refuserait.
 */

// -- Imports bibliothèques --
import { mergeAttributes, Node, type Attributes, type Editor, type Range } from '@tiptap/core'
import type { DOMOutputSpec } from '@tiptap/pm/model'
import { PluginKey, type Plugin } from '@tiptap/pm/state'
import { Suggestion, type SuggestionProps } from '@tiptap/suggestion'

// -- Imports internes --
import type {
  ReferenceNodeConfig,
  SuggestionBridgeState,
  SuggestionItem,
} from '@/components/ui/organisms/types/editor.types'

type Props = SuggestionProps<SuggestionItem, SuggestionItem>

/** Valeurs des attributs du nœud, en texte, dans l'ordre déclaré. */
const attrsOfNode = (
  config: ReferenceNodeConfig,
  raw: Record<string, unknown>,
): Record<string, string> =>
  Object.fromEntries(
    Object.keys(config.attrs).map((name: string): [string, string] => [
      name,
      String(raw[name] ?? ''),
    ]),
  )

/** État transmis à la liste de suggestions pour la saisie en cours. */
const toState = (config: ReferenceNodeConfig, props: Props): SuggestionBridgeState => ({
  kind: config.name,
  items: props.items,
  rect: props.clientRect?.() ?? null,
  choose: (item: SuggestionItem): void => props.command(item),
})

export const createReferenceNode = (config: ReferenceNodeConfig): Node =>
  Node.create({
    name: config.name,
    group: 'inline',
    inline: true,
    atom: true,
    selectable: false,

    addAttributes(): Attributes {
      return Object.fromEntries(
        Object.entries(config.attrs).map(
          ([name, htmlName]: [string, string]): [string, unknown] => [
            name,
            {
              default: null,
              parseHTML: (element: HTMLElement): string | null => element.getAttribute(htmlName),
              renderHTML: (attributes: Record<string, unknown>): Record<string, string> =>
                attributes[name] === null || attributes[name] === undefined
                  ? {}
                  : { [htmlName]: String(attributes[name]) },
            },
          ],
        ),
      ) as Attributes
    },

    parseHTML(): { tag: string }[] {
      return [{ tag: `span[data-type="${config.name}"]` }]
    },

    renderHTML({ node, HTMLAttributes }): DOMOutputSpec {
      return [
        'span',
        mergeAttributes({ 'data-type': config.name }, HTMLAttributes),
        config.display(attrsOfNode(config, node.attrs)),
      ]
    },

    renderText({ node }): string {
      return config.display(attrsOfNode(config, node.attrs))
    },

    addProseMirrorPlugins(): Plugin[] {
      return [
        Suggestion<SuggestionItem, SuggestionItem>({
          editor: this.editor,
          char: config.char,
          allowSpaces: config.allowSpaces === true,
          pluginKey: new PluginKey(`${config.name}Suggestion`),
          items: ({ query }: { query: string }): SuggestionItem[] | Promise<SuggestionItem[]> =>
            config.items(query),
          command: ({
            editor,
            range,
            props,
          }: {
            editor: Editor
            range: Range
            props: SuggestionItem
          }): void => {
            editor
              .chain()
              .focus()
              .insertContentAt(range, [
                { type: config.name, attrs: config.attrsOf(props) },
                { type: 'text', text: ' ' },
              ])
              .run()
          },
          render: (): {
            onStart: (props: Props) => void
            onUpdate: (props: Props) => void
            onExit: () => void
            onKeyDown: (props: { event: KeyboardEvent }) => boolean
          } => ({
            onStart: (props: Props): void => config.bridge.open(toState(config, props)),
            onUpdate: (props: Props): void => config.bridge.update(toState(config, props)),
            onExit: (): void => config.bridge.close(),
            onKeyDown: ({ event }: { event: KeyboardEvent }): boolean =>
              config.bridge.keyDown(event),
          }),
        }),
      ]
    },
  })
