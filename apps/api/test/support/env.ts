import { loadTestEnv } from './test-env.js'

Object.assign(process.env, loadTestEnv())
