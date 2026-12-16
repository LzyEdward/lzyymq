// User-initiated LAN hosting. The standard local launcher stays on loopback.
import {networkInterfaces} from 'node:os';
import {isIPv4} from 'node:net';
import {createInterface} from 'node:readline/promises';
import {pathToFileURL} from 'node:url';

export function lanChoices(interfaces) {
  const choices = [];
  for (const [name, entries] of Object.entries(interfaces)) {
    for (const {internal, address} of entries || []) {
      if (internal || !isIPv4(address)) continue;
      const [a,b] = address.split('.').map(Number);
      if (a===10 || (a===172 && b>=16 && b<=31) || (a===192 && b===168)) {
        choices.push({name, address});
      }
    }
  }
  return choices;
}

export function selectLan(choices, answer) {
  if (!/^[1-9]\d*$/.test(answer.trim())) return null;
  return choices[Number(answer) - 1]?.address ?? null;
}

async function run() {
  const choices = lanChoices(networkInterfaces());
  if (!choices.length) {
    console.log('找不到局域网地址。请先连接与好友相同的 Wi-Fi。');
    return;
  }
  console.log('来拍！  ·  局域网 1v1\n');
  console.log('开启后，同一网络内的设备可以访问游戏。请只在信任的网络上开启。');
  choices.forEach(({name,address},i) => console.log('  ' + (i+1) + '   ' + name + '   ' + address));
  const input = createInterface({input:process.stdin,output:process.stdout});
  let host;
  try {
    host = selectLan(choices, await input.question('输入要开启联机的网卡序号，直接回车取消  '));
  } finally {
    input.close();
  }
  if (!host) {
    console.log('未开启联机。');
    return;
  }
  process.env.HOST = host;
  process.env.PORT = '5176';
  console.log('两台电脑打开下方显示的同一个网址，进入「好友联机」。关闭此窗口即可停止联机。');
  await import('./server.mjs');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await run();
}
