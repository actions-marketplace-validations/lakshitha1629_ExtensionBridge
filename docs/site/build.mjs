import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { marked } from '../../data/docs-tools/node_modules/marked/lib/marked.esm.js';

const repo = 'https://github.com/lakshitha1629/ExtensionBridge';
const market = 'https://github.com/marketplace/actions/extensionbridge';
const out = 'dist/guide';
await mkdir(out, {recursive: true});
for (const file of ['style.css', 'copy.js']) await copyFile('docs/site/'+file, out+'/'+file);
await copyFile('examples/extension.yml', out+'/extension.yml');
const wrapper = await readFile('docs/site/layout.html','utf8');
for (const [source, target, title] of [
  ['README.md','index.html','Quick start'],
  ['docs/publishing.md','publishing.html','Publishing guide'],
  ['examples/extension.yml','workflow.html','Workflow example']
]) {
  let md = await readFile(source,'utf8');
  if (target === 'workflow.html') md = '# Workflow example\n\nSave as `.github/workflows/extension.yml`. Pushes to main build a ZIP. Manual runs on main can also use the selected store mode after [API setup](docs/publishing.md).\n\n<a class="download" href="extension.yml" download>Download extension.yml ↓</a>\n\n```yaml\n'+md+'\n```';
  const sections = [];
  const body = marked.parse(md)
    .replace(/<h1>.*?<\/h1>/,'')
    .replace(/<p><a href="https:\/\/lakshitha1629\.github\.io\/ExtensionBridge\/".*?<\/p>/,'')
    .replace(/href="(?:\.\.\/)?examples\/extension.yml"/g,'href="workflow.html"')
    .replaceAll('href="docs/publishing.md','href="publishing.html')
    .replaceAll('href="../README.md','href="index.html')
    .replace(/href="(LICENSE|SECURITY.md|CONTRIBUTING.md)"/g,'href="'+repo+'/blob/main/$1"')
    .replace(/<h2>(.*?)<\/h2>/g,(_,text)=>{
      const id = text.toLowerCase().replaceAll('?','').replaceAll(' ','-');
      sections.push('<a href="#'+id+'">'+text+'</a>');
      return '<h2 id="'+id+'">'+text+'</h2>';
    })
    .replaceAll('<table>','<div class="scroll"><table>').replaceAll('</table>','</table></div>');
  const html = wrapper.replaceAll('@@title',title).replaceAll('@@repo',repo).replaceAll('@@market',market)
    .replace('@@nav',sections.join('')).replace('@@body',()=>body)
    .replace('href="'+target+'" class="tab"', 'href="'+target+'" aria-current="page" class="tab"')
    .replace('@@intro',target === 'index.html' ? await readFile('docs/site/intro.html','utf8') : '<h1>'+title+'</h1>');
  await writeFile(out+'/'+target,html);
}
