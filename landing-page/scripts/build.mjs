// Portable build of the web worker and schema. Deployment configuration belongs to the host.
import {copyFileSync, cpSync, mkdirSync} from 'node:fs'
import './bundle.mjs'

mkdirSync('dist/server',{recursive:true})
copyFileSync('worker/index.js','dist/server/index.js')
cpSync('drizzle','dist/drizzle',{recursive:true})
console.log('Built dist/server/index.js and copied the database migrations.')
