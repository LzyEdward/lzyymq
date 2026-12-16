import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lanChoices,selectLan} from '../lan-start.mjs';

test('LAN launcher lists private IPv4 choices and only binds after explicit selection',()=>{
  const rows=lanChoices({
    WiFi:[{address:'192.168.3.9'},{address:'169.254.7.4'},{address:'fe80::ff'}],
    Ethernet:[{address:'10.12.34.5'},{address:'172.31.2.9'},{address:'172.32.2.9'},{address:'192.0.2.1'}],
    Loop:[{address:'127.0.0.1',internal:true},{address:'10.0.0.1',internal:true}]
  });
  assert.deepEqual(rows.map(row=>row.address),['192.168.3.9','10.12.34.5','172.31.2.9']);
  for (const answer of ['', ' ', '-1', '0', '4', '2.0', '0.0.0.0']) assert.equal(selectLan(rows,answer),null);
  assert.equal(selectLan(rows,' 1 '),'192.168.3.9');
  assert.equal(selectLan(rows,'2'),'10.12.34.5');
});
