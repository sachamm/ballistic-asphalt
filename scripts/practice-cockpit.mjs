// SPDX-License-Identifier: GPL-3.0-only
// Local, read-only fixture server. No user data, directory listing or writes.
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";

const root=new URL("../",import.meta.url);
const routes=new Set(["/assets/vehicle.svg",...["index.html","practice.css","practice.mjs","session.mjs"].map(name=>"/experiments/practice/"+name)]);
const types={svg:"image/svg+xml",mjs:"text/javascript",css:"text/css",html:"text/html"};

export async function openPractice() {
  const server=createServer(async(request,response)=>{
    const path=request.url;
    if(request.method!=="GET" || request.headers.host!==`127.0.0.1:${server.address()?.port}`
      || !(path==="/"||routes.has(path)||/^\/module\/rules\/[a-z0-9-]+\.mjs$/.test(path))){
      response.writeHead(404).end();return;
    }
    if(path==="/"){response.writeHead(302,{Location:"/experiments/practice/index.html"}).end();return;}
    try{
      const data=await readFile(new URL(path.slice(1),root));
      response.writeHead(200,{"Content-Type":types[path.split(".").at(-1)]+"; charset=utf-8",
        "Cache-Control":"no-store","X-Content-Type-Options":"nosniff",
        "Content-Security-Policy":"default-src 'self'; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'"});
      response.end(data);
    }catch{response.writeHead(404).end();}
  });
  await new Promise((accept,reject)=>server.once("error",reject).listen(0,"127.0.0.1",accept));
  return {url:`http://127.0.0.1:${server.address().port}/experiments/practice/index.html`,
    close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();})};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {url}=await openPractice();
  console.log(`Public fixture only. Open ${url} and press Ctrl+C here to stop.`);
}
