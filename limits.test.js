import { Handlebars, AsyncHandlebars } from './index.js'

/**
 * Renders a template under some limits, and answers with the type of the error if it is refused.
 *
 * @test '{{#each items}}{{this}}{{/each}}', 2 returns 'ab'
 * @test '{{#each items}}{{this}}{{/each}}', 1 returns 'Exceeded Allowed Length'
 */
export function arrayLimit (template, maxArrayLength) {
  return attempt(() => new Handlebars({ limits: { maxArrayLength } }).compile(template)({ items: ['a', 'b'] }))
}

/**
 * @test 4, false returns 'xxxx'
 * @test 3, false returns 'Exceeded Allowed Length'
 * @test 3, true returns 'Exceeded Allowed Length'
 */
export function outputLimit (maxStringLength, interpreted) {
  return attempt(() => new Handlebars({ interpreted, limits: { maxStringLength } }).compile('{{#each items}}x{{/each}}')({ items: [1, 2, 3, 4] }))
}

/**
 * @test 6, false returns 'ran'
 * @test 5, false returns 'Exceeded Allowed Iterations'
 * @test 5, true returns 'Exceeded Allowed Iterations'
 */
export function iterationLimit (maxIterations, interpreted) {
  return attempt(() => {
    new Handlebars({ interpreted, limits: { maxIterations } }).compile('{{#each a}}{{#each ../b}}{{/each}}{{/each}}')({ a: [1, 2], b: [1, 2] })
    return 'ran'
  })
}

/**
 * @test 100 returns 'x'
 * @test 300 returns 'Exceeded Allowed Rule Depth'
 */
export function nestingLimit (blocks) {
  return attempt(() => new Handlebars().compile('{{#if a}}'.repeat(blocks) + 'x' + '{{/if}}'.repeat(blocks))({ a: true }))
}

/**
 * @test 3 resolves 'Exceeded Allowed Length'
 * @test 4 resolves 'xxxx'
 */
export async function asyncOutputLimit (maxStringLength) {
  const hbs = new AsyncHandlebars({ limits: { maxStringLength } })
  try {
    return await hbs.compile('{{#each items}}x{{/each}}')({ items: [1, 2, 3, 4] })
  } catch (e) {
    return e.type
  }
}

function attempt (render) {
  try {
    return render()
  } catch (e) {
    return e.type
  }
}
