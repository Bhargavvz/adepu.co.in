import type { Member, Relationship } from './schemas'

type Person = Pick<Member, 'id' | 'gender' | 'order' | 'birthDate' | 'displayName'>
type Link = Pick<Relationship, 'from' | 'to' | 'type'>
/** P = up to a parent, C = down to a child, S = across to a spouse, B = across to a brother or sister. */
type Step = 'P' | 'C' | 'S' | 'B'

export interface Kin {
  english: string
  /** Null when Telugu has no single settled word for it, or when the family data cannot decide which applies. */
  telugu: string | null
  /** Everyone on the way, both ends included. */
  path: string[]
}

export interface KinGroups {
  parents: string[]
  spouses: string[]
  siblings: string[]
  children: string[]
  grandparents: string[]
  grandchildren: string[]
  auntsUncles: string[]
  cousins: string[]
  niecesNephews: string[]
  inLaws: string[]
}

const push = (map: Map<string, string[]>, key: string, value: string) => {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

export class Family {
  readonly people: Map<string, Person>
  readonly #parents = new Map<string, string[]>()
  readonly #children = new Map<string, string[]>()
  readonly #spouses = new Map<string, string[]>()

  constructor(people: readonly Person[], links: readonly Link[]) {
    this.people = new Map(people.map((person) => [person.id, person]))
    for (const { from, to, type } of links) {
      if (!this.people.has(from) || !this.people.has(to)) continue
      if (type === 'parentOf') {
        push(this.#children, from, to)
        push(this.#parents, to, from)
      } else {
        push(this.#spouses, from, to)
        push(this.#spouses, to, from)
      }
    }
  }

  #sorted(ids: Iterable<string>): string[] {
    return [...new Set(ids)].sort(
      (a, b) => (this.people.get(a)?.order ?? 0) - (this.people.get(b)?.order ?? 0),
    )
  }

  parents = (id: string) => this.#sorted(this.#parents.get(id) ?? [])
  children = (id: string) => this.#sorted(this.#children.get(id) ?? [])
  spouses = (id: string) => this.#sorted(this.#spouses.get(id) ?? [])
  siblings = (id: string) =>
    this.#sorted(this.parents(id).flatMap((parent) => this.children(parent))).filter((other) => other !== id)

  #gender = (id: string | undefined) => (id ? this.people.get(id)?.gender : undefined)

  /** True when a is older than b, null when the family data cannot say. Birth order only decides between siblings. */
  #older(a: string | undefined, b: string | undefined): boolean | null {
    if (!a || !b) return null
    const [first, second] = [this.people.get(a), this.people.get(b)]
    if (!first || !second) return null
    const years = [first, second].every((p) => p.birthDate && !p.birthDate.startsWith('--'))
    if (years && first.birthDate !== second.birthDate)
      return String(first.birthDate) < String(second.birthDate)
    return this.siblings(a).includes(b) ? first.order < second.order : null
  }

  /** The shortest way from one person to another. Blood comes before marriage when both are equally short. */
  #walk(from: string, to: string): { steps: Step[]; path: string[] } | null {
    if (!this.people.has(from) || !this.people.has(to)) return null
    const queue: { id: string; steps: Step[]; path: string[] }[] = [{ id: from, steps: [], path: [from] }]
    const seen = new Set([from])
    for (let current = queue.shift(); current; current = queue.shift()) {
      if (current.id === to) return current
      const { id, steps, path } = current
      const next: [Step, string[]][] = [
        ['P', this.parents(id)],
        ['C', this.children(id)],
        ['B', this.siblings(id)],
        ['S', this.spouses(id)],
      ]
      for (const [step, ids] of next) {
        for (const other of ids) {
          if (seen.has(other)) continue
          seen.add(other)
          queue.push({ id: other, steps: [...steps, step], path: [...path, other] })
        }
      }
    }
    return null
  }

  /** What `to` is to `from`: relate(nishanth, srinivasulu) is "Father's younger brother", "Babai". */
  relate(from: string, to: string): Kin | null {
    if (from === to) return null
    const walk = this.#walk(from, to)
    if (!walk) return null
    const { steps, path } = walk
    const words = this.#name(steps.join(''), path)
    return words ? { ...words, path } : { english: this.#describe(steps, path), telugu: null, path }
  }

  #name(route: string, path: string[]): { english: string; telugu: string | null } | null {
    const ego = path[0]
    const to = path.at(-1)
    const male = this.#gender(to) === 'male'
    const pick = (man: string, woman: string) => (male ? man : woman)
    const say = (english: string, telugu: string | null) => ({ english, telugu })
    /** Chooses between an elder and a younger word, and gives neither when age is unknown. */
    const byAge = (older: boolean | null, elder: string, younger: string) =>
      older === null ? null : older ? elder : younger
    const age = (older: boolean | null) => (older === null ? '' : older ? 'elder ' : 'younger ')
    const sibling = (older: boolean | null) => byAge(older, pick('Anna', 'Akka'), pick('Tammudu', 'Chelli'))
    /** Cross-cousins and siblings-in-law share these words. */
    const inLaw = (older: boolean | null) =>
      byAge(older, pick('Bava', 'Vadina'), pick('Bavamaridi', 'Maradalu'))

    switch (route) {
      case 'P':
        return say(pick('Father', 'Mother'), pick('Nanna', 'Amma'))
      case 'C':
        return say(pick('Son', 'Daughter'), pick('Koduku', 'Kuthuru'))
      case 'S':
        return say(pick('Husband', 'Wife'), pick('Bharta', 'Bharya'))
      case 'PP': {
        const viaFather = this.#gender(path[1]) === 'male'
        return say(
          `${viaFather ? 'Father’s' : 'Mother’s'} ${pick('father', 'mother')}`,
          male ? 'Thatha' : viaFather ? 'Nanamma' : 'Ammamma',
        )
      }
      case 'CC':
        return say(pick('Grandson', 'Granddaughter'), pick('Manavadu', 'Manavaralu'))
      case 'B': {
        const older = this.#older(to, ego)
        const english = `${age(older)}${pick('brother', 'sister')}`
        return say(english.charAt(0).toUpperCase() + english.slice(1), sibling(older))
      }
      case 'PB': {
        const viaFather = this.#gender(path[1]) === 'male'
        const older = this.#older(to, path[1])
        const english = `${viaFather ? 'Father’s' : 'Mother’s'} ${age(older)}${pick('brother', 'sister')}`
        if (viaFather) return say(english, male ? byAge(older, 'Peddananna', 'Babai') : 'Atta')
        return say(english, male ? 'Mavayya' : byAge(older, 'Peddamma', 'Pinni'))
      }
      case 'PBS': {
        const viaFather = this.#gender(path[1]) === 'male'
        const bloodMale = this.#gender(path[2]) === 'male'
        const older = this.#older(path[2], path[1])
        const english = `${viaFather ? 'Father’s' : 'Mother’s'} ${age(older)}${bloodMale ? 'brother’s wife' : 'sister’s husband'}`
        if (viaFather) return say(english, bloodMale ? byAge(older, 'Peddamma', 'Pinni') : 'Mavayya')
        return say(english, bloodMale ? 'Atta' : byAge(older, 'Peddananna', 'Babai'))
      }
      case 'PBC': {
        // Children of two brothers or of two sisters count as brothers and sisters; the rest are cross-cousins.
        const parallel = this.#gender(path[1]) === this.#gender(path[2])
        const older = this.#older(to, ego)
        const side = `${this.#gender(path[1]) === 'male' ? 'father’s' : 'mother’s'} ${this.#gender(path[2]) === 'male' ? 'brother’s' : 'sister’s'}`
        return say(`Cousin, ${side} ${pick('son', 'daughter')}`, parallel ? sibling(older) : inLaw(older))
      }
      case 'BC': {
        const parallel = this.#gender(ego) === this.#gender(path[1])
        const english = `${this.#gender(path[1]) === 'male' ? 'Brother’s' : 'Sister’s'} ${pick('son', 'daughter')}`
        return say(english, parallel ? pick('Koduku', 'Kuthuru') : pick('Menalludu', 'Menakodalu'))
      }
      case 'BS': {
        const older = this.#older(path[1], ego)
        return say(
          male
            ? `${age(older)}sister’s husband`.replace(/^./, (c) => c.toUpperCase())
            : `${age(older)}brother’s wife`.replace(/^./, (c) => c.toUpperCase()),
          inLaw(older),
        )
      }
      case 'SP':
        return say(pick('Father-in-law', 'Mother-in-law'), pick('Mavayya', 'Atta'))
      case 'SB': {
        const older = this.#older(to, path[1])
        const spouse = this.#gender(path[1]) === 'male' ? 'Husband’s' : 'Wife’s'
        return say(`${spouse} ${age(older)}${pick('brother', 'sister')}`, inLaw(older))
      }
      case 'SBC': {
        const parallel = this.#gender(path[1]) === this.#gender(path[2])
        const spouse = this.#gender(path[1]) === 'male' ? 'Husband’s' : 'Wife’s'
        const english = `${spouse} ${this.#gender(path[2]) === 'male' ? 'brother’s' : 'sister’s'} ${pick('son', 'daughter')}`
        return say(english, parallel ? pick('Koduku', 'Kuthuru') : pick('Menalludu', 'Menakodalu'))
      }
      case 'CS':
        return say(pick('Son-in-law', 'Daughter-in-law'), pick('Alludu', 'Kodalu'))
      case 'CSP':
        return say(pick('Child’s father-in-law', 'Child’s mother-in-law'), pick('Viyyankudu', 'Viyyapuralu'))
      default:
        return null
    }
  }

  #describe(steps: Step[], path: string[]): string {
    const words = {
      P: ['father', 'mother'],
      C: ['son', 'daughter'],
      S: ['husband', 'wife'],
      B: ['brother', 'sister'],
    }
    const text = steps.map((step, i) => words[step][this.#gender(path[i + 1]) === 'male' ? 0 : 1]).join('’s ')
    return text.charAt(0).toUpperCase() + text.slice(1)
  }

  groups(id: string): KinGroups {
    const unique = (ids: string[], not: string[] = []) =>
      this.#sorted(ids).filter((x) => x !== id && !not.includes(x))
    const parents = this.parents(id)
    const spouses = this.spouses(id)
    const siblings = this.siblings(id)
    const children = this.children(id)
    const blood = parents.flatMap(this.siblings)
    return {
      parents,
      spouses,
      siblings,
      children,
      grandparents: unique(parents.flatMap(this.parents)),
      grandchildren: unique(children.flatMap(this.children)),
      auntsUncles: unique([...blood, ...blood.flatMap(this.spouses)], parents),
      cousins: unique(blood.flatMap(this.children), siblings),
      niecesNephews: unique(
        [...siblings, ...spouses.flatMap(this.siblings)].flatMap(this.children),
        children,
      ),
      inLaws: unique([
        ...spouses.flatMap(this.parents),
        ...spouses.flatMap(this.siblings),
        ...siblings.flatMap(this.spouses),
        ...children.flatMap(this.spouses),
      ]),
    }
  }

  /** Why a new link would break the tree, or null when it is fine. */
  problemWith(link: Link): string | null {
    const { from, to, type } = link
    if (from === to) return 'A person cannot be related to themselves.'
    if (!this.people.has(from) || !this.people.has(to)) return 'One of these people no longer exists.'
    if (type === 'spouseOf') {
      if (this.spouses(from).includes(to)) return 'They are already recorded as married.'
      if (this.#descends(from, to) || this.#descends(to, from)) return 'One of them descends from the other.'
      return null
    }
    if (this.children(from).includes(to)) return 'This parent and child are already linked.'
    if (this.parents(to).length >= 2) return 'This person already has two parents.'
    if (this.#descends(from, to)) return 'That would make someone their own ancestor.'
    if (this.spouses(from).includes(to)) return 'They are recorded as married to each other.'
    return null
  }

  /** True when `id` descends from `ancestor`. */
  #descends(id: string, ancestor: string): boolean {
    const queue = [...this.parents(id)]
    const seen = new Set<string>()
    for (let next = queue.pop(); next; next = queue.pop()) {
      if (next === ancestor) return true
      if (seen.has(next)) continue
      seen.add(next)
      queue.push(...this.parents(next))
    }
    return false
  }
}
