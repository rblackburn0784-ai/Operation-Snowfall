import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
const base=new URL("../src/snowfall/platform/static/",import.meta.url);
const html=readFileSync(new URL("registration.html",base),"utf8");
const script=readFileSync(new URL("prize-centre.js",base),"utf8");
test("prize centre is visible only on entry and uses separate protected staff endpoints",()=>{
 for(const id of ["openPrizeCentre","prizeCentre","prizeAdmin","prizeActionForm","prizeExport","prizeAudit"])assert.ok(html.includes('id="'+id+'"'));
 assert.match(html,/id="prizeAdmin" hidden/);
 assert.match(script,/isStaff\?"\/v1\/staff\/prizes":"\/v1\/prizes"/);
 assert.match(script,/request\("\/v1\/staff\/prizes",\{action,revision:data.revision/);
 assert.doesNotMatch(script,/innerHTML\s*=|\/v1\/game\//);
 assert.match(script,/if\(!isStaff\|\|!data\)return/);
});
