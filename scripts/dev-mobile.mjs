import { spawn } from "node:child_process";
import net from "node:net";
import os from "node:os";

function getLanIpv4Addresses() {
  const nets = os.networkInterfaces();
  const ips = [];

  for (const [iface, entries] of Object.entries(nets)) {
    if (!entries) continue;
    for (const netInfo of entries) {
      if (netInfo.family === "IPv4" && !netInfo.internal) {
        ips.push({ iface, address: netInfo.address });
      }
    }
  }

  // Put Wi-Fi / primary interfaces (en0, en1) first
  ips.sort((a, b) => {
    const score = (name) => (name === "en0" ? 0 : name.startsWith("en") ? 1 : 2);
    return score(a.iface) - score(b.iface);
  });

  return ips;
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on("error", () => resolve(false));
    server.listen(port, "0.0.0.0", () => {
      server.close(() => resolve(true));
    });
  });
}

async function findAvailablePort(startPort, maxTries = 20) {
  for (let p = startPort; p < startPort + maxTries; p++) {
    if (await isPortAvailable(p)) return p;
  }
  return startPort;
}

const preferredPort = Number(process.env.PORT || 3000);
const port = await findAvailablePort(preferredPort);
const lanIps = getLanIpv4Addresses();

console.log("\n📱 Long Receipt Scanner — Mobile HTTPS Dev Server");
if (port !== preferredPort) {
  console.log(`   ⚠ Port ${preferredPort} is in use, automatically using port ${port}`);
}
console.log(`   Local:   https://localhost:${port}`);
if (lanIps.length > 0) {
  for (const { iface, address } of lanIps) {
    console.log(`   Mobile:  https://${address}:${port}  (${iface})`);
  }
} else {
  console.log("   Mobile:  (No LAN IPv4 address detected)");
}
console.log("");

const child = spawn(
  "pnpm",
  [
    "--filter",
    "demo",
    "exec",
    "next",
    "dev",
    "-H",
    "0.0.0.0",
    "-p",
    String(port),
    "--experimental-https",
  ],
  { stdio: "inherit", shell: process.platform === "win32" },
);

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
