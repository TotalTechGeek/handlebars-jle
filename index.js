import { AsyncLogicEngine, LogicEngine, Compiler, Constants } from "json-logic-engine";
import { parse } from './parser/jl-parser-entry.js'
import { setupEngine, contextReads } from "./methods.js";

/**
 * @typedef {object} Limits
 * @property {number} [maxStringLength] The longest output a template may render.
 * @property {number} [maxArrayLength] The longest list that can be looped over.
 * @property {number} [maxIterations] The loop iterations one render may run, nested loops included.
 * @property {number} [maxRuleDepth] How deeply a template may nest; a block is about four levels.
 * @property {number} [maxDepth] How deeply a `reduce` accumulator can nest.
 */

/**
 * The limits used unless others are given. Set one to `Infinity` to turn it off.
 * @type {Readonly<Limits>}
 */
export const DEFAULT_LIMITS = Object.freeze({
  maxStringLength: 1 << 22,
  maxArrayLength: 100000,
  maxIterations: 1000000,
  maxRuleDepth: 1000
});

/**
 * Loops and most helpers build their output without the engine seeing it, so its length is checked here.
 */
function checkOutput (output, max) {
  if (typeof output === 'string' && output.length > max) throw { type: 'Exceeded Allowed Length' }
  return output
}

/**
 * Internal function to register a partial with the engine.
 * @param {string} name
 * @param {string} script
 * @param {{ noEscape?: boolean, recurse?: boolean }} options
 * @param {LogicEngine | AsyncLogicEngine} engine
 * @param {boolean} interpreted
 */
function registerPartial (name, script, options, engine, interpreted) {
  if (interpreted) {
    const logic = compileToJSON(script, options)
    const isSync = engine.methods.map[Constants.Sync](logic, { engine })
    engine.templates[name] = (context, above, engine) => (isSync ? engine.fallback || engine : engine).run(logic, context, { above })
    engine.templates[name][Constants.Sync] = isSync
    engine.templates[name].deterministic = engine.methods.map.deterministic([null, logic], { engine })
    engine.templates[name].deterministicInline = engine.methods.if.deterministic(logic, { engine })
    engine.templates[name].reads = contextReads(logic)
    engine.templates[name].usesPartialBlock = JSON.stringify(logic).includes('"%partialBlockContent"')
    return
  }
  const logic = compileToJSON(script, {...options, methods: engine.methods })
  engine.templates[name] = Compiler.build(logic, { engine, avoidInlineAsync: true, extraArguments: 'above' })
  engine.templates[name].deterministic = engine.methods.map.deterministic([null, logic], { engine })
  engine.templates[name].deterministicInline = engine.methods.if.deterministic(logic, { engine })
  engine.templates[name][Constants.Sync] = engine.methods.map[Constants.Sync](logic, { engine })
  engine.templates[name].reads = contextReads(logic)
  engine.templates[name].usesPartialBlock = JSON.stringify(logic).includes('"%partialBlockContent"')
}



export class Handlebars {
  #interpreted;

  /**
   * @param {{ interpreted?: boolean, limits?: Limits }} [options]
   */
  constructor ({ interpreted = false, limits = {} } = {}) {
    this.#interpreted = interpreted
    /**
     * The logic engine
     * @type {import('json-logic-engine').LogicEngine}
     * @public
     */
    this.engine = setupEngine(new LogicEngine(undefined, { ...DEFAULT_LIMITS, ...limits }))
  }

  /**
   *
   * @param {string} script
   * @param {{ noEscape?: boolean, recurse?: boolean }} options
   * @returns {(data: any) => string}
   */
  compile (script, options = {}) {
    const logic = compileToJSON(script, { ...options, methods: this.engine.methods })
    const render = this.#interpreted ? (data) => this.engine.run(logic, data) : this.engine.build(logic)
    const max = this.engine.options.maxStringLength
    return (data) => checkOutput(render(data), max)
  }

  /**
   * Registers a partial that can be run with JSON data, uses the logic compiler
   * @param {string} name
   * @param {string} script
   * @param {{ noEscape?: boolean, recurse?: boolean }} options
   */
  register (name, script, options = {}) {
    registerPartial(name, script, options, this.engine, this.#interpreted)
  }
}

export class AsyncHandlebars {
  #interpreted;



  /**
   * @param {{ interpreted?: boolean, limits?: Limits }} [options]
   */
  constructor ({ interpreted = false, limits = {} } = {}) {
    this.#interpreted = interpreted
    /**
     * The async logic engine
     * @type {import('json-logic-engine').AsyncLogicEngine}
     * @public
     */
    this.engine = setupEngine(new AsyncLogicEngine(undefined, { ...DEFAULT_LIMITS, ...limits }))
  }

  /**
   * Compiles a handlebars template string to a function that can be run with JSON data
   * @param {string} str
   * @param {{ noEscape?: boolean, recurse?: boolean }} options
   * @returns {(data: any) => Promise<string>}
   */
  compile (script, options = {}) {
    const logic = compileToJSON(script, { ...options, methods: this.engine.methods })
    const max = this.engine.options.maxStringLength
    if (this.#interpreted) return async (data) => checkOutput(await this.engine.run(logic, data), max)
    let method = this.engine.build(logic)
    let finished = false
    return async (data) => {
      if (!finished) {
        method = await method
        finished = true
      }
      return checkOutput(await method(data), max)
    }
  }

  /**
   * Compiles a handlebars template string to a function that can be run with JSON data
   * This will produce a function with less overhead than the `compile` method.
   * @param {string} str
   * @param {{ noEscape?: boolean, recurse?: boolean }} options
   * @returns {Promise<(data: any) => Promise<string>>}
   */
  compileAsync (script, options = {}) {
    const logic = compileToJSON(script, { ...options, methods: this.engine.methods })
    const max = this.engine.options.maxStringLength
    const render = this.#interpreted ? Promise.resolve((data) => this.engine.run(logic, data)) : this.engine.build(logic)
    return render.then((method) => async (data) => checkOutput(await method(data), max))
  }

  /**
   * Registers a partial that can be run with JSON data, uses the logic compiler
   * @param {string} name
   * @param {string} script
   * @param {{ noEscape?: boolean, recurse?: boolean }} options
   */
  register (name, script, options = {}) {
    registerPartial(name, script, options, this.engine, this.#interpreted)
  }
}

/**
 * Takes a handlebars template string and returns a JSON Logic object
 * @param {string} str
 * @param {{ noEscape?: boolean, recurse?: boolean }} options
 * @returns {*} A JSON Logic object representing the handlebars template
 */
export function compileToJSON (str, options = {}) {
  return parse(str, options)
}
