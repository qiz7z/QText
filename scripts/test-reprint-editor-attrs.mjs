import assert from 'node:assert/strict'
import { Schema } from '@milkdown/prose/model'
import { sameNode } from '../src/renderer/src/lib/source-reprint/reprint.js'
import { areDocumentsEquivalentByProjection, registerProjector } from '../src/renderer/src/lib/source-sync/projection.js'

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { content: 'inline*', group: 'block' },
    heading: { content: 'inline*', group: 'block', attrs: { level: { default: 2 }, id: { default: '' } } },
    text: { group: 'inline' },
    image: { group: 'inline', inline: true, atom: true, attrs: { src: {} } },
    code_block: { content: 'text*', group: 'block', code: true, attrs: { language: { default: '' } } }
  },
  marks: { strong: {}, link: { attrs: { href: {} } } }
})
let projections = 0
// A transparent projector isolates whether equality unnecessarily invokes an
// expensive serialize/parse at all. Real Milkdown / Markdown semantics and
// source fidelity are covered separately by test:source-reprint-ui.
registerProjector(schema, {
  serialize: doc => { projections++; return JSON.stringify(doc.toJSON()) },
  parse: text => schema.nodeFromJSON(JSON.parse(text))
})
const heading = (text, id = '', level = 2, marks = []) => schema.nodes.heading.create({ id, level }, schema.text(text, marks))
const start = performance.now()
for (let i = 0; i < 600; i++) {
  const parsed = heading('Section ' + i)
  const live = schema.nodes.heading.create({ id: 'section-' + i, level: 2 }, parsed.content)
  assert.equal(sameNode(parsed, live), true)
}
const unchangedProjections = projections
console.log('600 unchanged headings: projections=' + unchangedProjections + ', ms=' + (performance.now()-start).toFixed(1))
assert.equal(sameNode(heading('A'), heading('B', 'live')), false, 'actual text edit must not be ignored')
assert.equal(sameNode(heading('A'), heading('A', 'live', 3)), false, 'heading level is meaningful')
assert.equal(sameNode(heading('A'), heading('A', 'live', 2, [schema.marks.strong.create()])), false, 'inline marks are meaningful')
const imageHeading = src => schema.nodes.heading.create({ id: src }, schema.nodes.image.create({ src }))
assert.equal(sameNode(imageHeading('a.png'), imageHeading('b.png')), false, 'inline atoms cannot use text-only equality')
assert.ok(projections > unchangedProjections, 'changed content still takes the semantic projection path')
assert.equal(unchangedProjections, 0, 'editor-only heading ids must not force one Markdown projection per unchanged heading')
console.log('PASS reprint equality: identical inline fragments skip projection; text, levels, marks and atoms remain distinct')

// The final validator must use the same safe fast equality, otherwise removing
// projections from the diff merely moves the same work to verification.
const before = []
const after = []
for (let i = 0; i < 600; i++) {
  before.push(heading('Validator ' + i))
  after.push(schema.nodes.heading.create({ id: 'v-' + i, level: 2 }, before[i].content))
}
projections = 0
assert.equal(areDocumentsEquivalentByProjection(schema.node('doc', null, before), schema.node('doc', null, after)).equal, true)
const validatorProjections = projections
console.log('600 validator headings: projections=' + validatorProjections)
const compare = (a, b) => areDocumentsEquivalentByProjection(schema.node('doc', null, [a]), schema.node('doc', null, [b])).equal
assert.equal(compare(heading('Original'), heading('Changed', 'id')), false)
assert.equal(compare(heading('Title', '', 2), heading('Title', 'id', 3)), false)
assert.equal(compare(heading('Link', '', 2, [schema.marks.link.create({ href: 'https://one.example' })]), heading('Link', 'id', 2, [schema.marks.link.create({ href: 'https://two.example' })])), false)
assert.equal(compare(imageHeading('one.png'), imageHeading('two.png')), false)
assert.ok(projections > validatorProjections, 'actual changes still projected by validator')
assert.equal(validatorProjections, 0, 'final verification must not reparse unchanged headings due only to editor ids')
console.log('PASS projection validator: editor-only ids skip parsing; changed text, heading levels, links and images still rejected')
