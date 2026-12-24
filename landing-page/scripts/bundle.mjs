import { readFileSync, writeFileSync } from 'node:fs'

const source = file => readFileSync('worker/' + file, 'utf8')
const types = {
  'tour.svg':'image/svg+xml', 'icon.svg':'image/svg+xml', 'OFL.txt':'text/plain',
  'cast.webp':'image/webp', 'characters.webp':'image/webp', 'friends.webp':'image/webp', 'cells.webp':'image/webp',
  'dm-400.woff':'font/woff', 'dm-700.woff':'font/woff'
}
export const assets = Object.fromEntries(Object.entries(types).map(([name, type]) =>
  ['/' + name, [type, readFileSync('worker/' + name, 'base64')]]
))

export function pages({ assignment, signup }) {
  function render({ styles, script, ...copy }) {
    const parts = {
      ...copy, assignment,
      styles: ['site.css', ...styles].map(source).join('\n'),
      script: source('main.js')
        .replace('/* SIGNUP */', () => signup)
        .replace('/* INTERACTION */', () => source(script))
    }
    return source('page.html').replace(/{{(\w+)}}/g, (_, key) => parts[key])
  }

  return {
    page: render({
      title: 'Cells — Social data',
      description: 'Cells is an open-source Airtable alternative in development for community groups and public research teams. Share selected fields over AT Protocol so other people can follow your updates in their own tools.',
      content: source('home.html').replace('<!-- BENEFITS -->', () => source('benefits.html')).replace('<!-- STORIES -->', () => source('stories.html')),
      styles: ['examples.css', 'benefits.css', 'stories.css'], script: 'demo.js',
      home: '', pricing: 'pricing.html', current: ''
    }),
    pricing: render({
      title: 'Pricing — Cells',
      description: 'Public records and collaborators are free. Estimate the monthly cost of hosting private records for your group with Cells.',
      content: source('pricing.html'), styles: ['pricing.css'], script: 'pricing.js',
      home: './', pricing: '#top', current: ' aria-current="page"'
    })
  }
}

const online = pages({ assignment: source('assignment.js'), signup: source('signup.js') })
writeFileSync('worker/index.js', source('backend.js') + '\nconst {page, pricing, assets} = ' + JSON.stringify({...online, assets}) + ';\n')
