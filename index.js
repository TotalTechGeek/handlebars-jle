import { AsyncLogicEngine, LogicEngine, Compiler, Constants } from "json-logic-engine";
import { parse } from './parser/jl-parser-entry.js'
import { setupEngine, contextReads } from "./methods.js";
const LIMITS = { maxStringLength: Infinity, maxArrayLength: Infinity, maxRuleDepth: Infinity };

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

  constructor ({ interpreted = false } = {}) {
    this.#interpreted = interpreted
    /**
     * The logic engine
     * @type {import('json-logic-engine').LogicEngine}
     * @public
     */
    this.engine = setupEngine(new LogicEngine(undefined, LIMITS))
  }

  /**
   *
   * @param {string} script
   * @param {{ noEscape?: boolean, recurse?: boolean }} options
   * @returns {(data: any) => string}
   */
  compile (script, options = {}) {
    const logic = compileToJSON(script, { ...options, methods: this.engine.methods })
    if (this.#interpreted) return (data) => this.engine.run(logic, data)
    return this.engine.build(logic)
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



  constructor ({ interpreted = false } = {}) {
    this.#interpreted = interpreted
    /**
     * The async logic engine
     * @type {import('json-logic-engine').AsyncLogicEngine}
     * @public
     */
    this.engine = setupEngine(new AsyncLogicEngine(undefined, LIMITS))
  }

  /**
   * Compiles a handlebars template string to a function that can be run with JSON data
   * @param {string} str
   * @param {{ noEscape?: boolean, recurse?: boolean }} options
   * @returns {(data: any) => Promise<string>}
   */
  compile (script, options = {}) {
    const logic = compileToJSON(script, { ...options, methods: this.engine.methods })
    if (this.#interpreted) return (data) => this.engine.run(logic, data)
    let method = this.engine.build(logic)
    let finished = false
    return async (data) => {
      if (!finished) {
        method = await method
        finished = true
      }
      return method(data)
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
    if (this.#interpreted) return Promise.resolve((data) => this.engine.run(logic, data))
    return this.engine.build(logic)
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
