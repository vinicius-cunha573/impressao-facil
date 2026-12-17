// Publica uma versão nova do app no GitHub (Releases), para o botão "Procurar atualização" achar.
// Uso: node ferramentas/publicar-versao.js "O que mudou nesta versão"   (usa a versão do package.json)
//      node ferramentas/publicar-versao.js --so-montar                  (só monta o zip em dist/)
// Precisa do gh (GitHub CLI) com acesso ao repositório de package.json "atualizacao.repo".
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const raiz = path.join(__dirname, '..');
const pkg = require(path.join(raiz, 'package.json'));
const versao = pkg.version;
const repo = pkg.atualizacao.repo;
const soMontar = process.argv.includes('--so-montar');
const notas = process.argv.slice(2).filter((a) => !a.startsWith('--')).join(' ') || ('Versão ' + versao);

// 1. Monta o zip só com o código do app (o mesmo que vai em resources/app).
const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'publicar-'));
fs.cpSync(path.join(raiz, 'src'), path.join(tmp, 'src'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ name: pkg.name, productName: pkg.productName, version: versao, main: pkg.main, atualizacao: pkg.atualizacao }, null, 2));
const nome = 'impressao-facil-app-' + versao + '.zip';
const zip = path.join(raiz, 'dist', nome);
fs.mkdirSync(path.dirname(zip), { recursive: true });
fs.rmSync(zip, { force: true });
execFileSync('zip', ['-qr9', zip, 'src', 'package.json'], { cwd: tmp });
fs.rmSync(tmp, { recursive: true, force: true });
const soma = crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
fs.writeFileSync(zip + '.sha256', soma + '  ' + nome + '\n');
console.log('montado:', zip, soma);
if (soMontar) process.exit(0);

// 2. Cria a versão no GitHub e manda os dois arquivos.
const gh = (args, opcoes) => execFileSync('gh', args, Object.assign({ encoding: 'utf8' }, opcoes));
const rel = JSON.parse(gh(['api', '-X', 'POST', 'repos/' + repo + '/releases', '-f', 'tag_name=v' + versao, '-f', 'name=Versão ' + versao, '-f', 'body=' + notas]));
for (const arq of [zip, zip + '.sha256']) {
  gh(['api', '-X', 'POST', 'https://uploads.github.com/repos/' + repo + '/releases/' + rel.id + '/assets?name=' + encodeURIComponent(path.basename(arq)),
    '-H', 'Content-Type: application/octet-stream', '--input', arq]);
}
console.log('publicado:', rel.html_url);
