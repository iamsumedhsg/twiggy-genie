import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

export function inspectorClient(cli, baseURL, token, era, log = console.log) {
  const entry = pathToFileURL(cli).href;
  return async function inspector(name, args = {}) {
    // Send the bearer over stdin. Keep it out of command lines, traces and transcripts.
    const code = `let data=""; for await(const chunk of process.stdin)data+=chunk;
      process.argv=["node",process.env.CLI,...JSON.parse(data)];
      const {runCli,handleError}=await import(process.env.CLI);
      await runCli(process.argv).then(()=>process.exit(0)).catch(handleError);`;
    const child = spawn(process.execPath, ["--input-type=module", "-e", code], {
      env: { ...process.env, CLI: entry },
      timeout: 60000,
    });
    let out = "",
      err = "";
    child.stdout.on("data", (s) => (out += s));
    child.stderr.on("data", (s) => (err += s));
    child.stdin.end(
      JSON.stringify([
        baseURL + "/mcp",
        "--protocol-era",
        era,
        "--header",
        "Authorization: Bearer " + token,
        "--method",
        name ? "tools/call" : "tools/list",
        ...(name ? ["--tool-name", name, "--tool-args-json", JSON.stringify(args)] : []),
      ]),
    );
    const exit = await new Promise((resolve) => child.once("close", (code, signal) => resolve(signal ?? code)));
    let result;
    try {
      result = JSON.parse(out);
    } catch {
      if (/401|Unauthorized/.test(err + out)) throw Error("401");
      throw Error(
        "Inspector " +
          (name ?? "list") +
          " failed (" + exit + "). " +
          (err + out).replaceAll(token, "[redacted]").slice(0, 250),
      );
    }
    if (!name) {
      const names = (result.tools ?? result).map((t) => t.name);
      assert.equal(names.length, 8);
      log("tools/list", names.join(","));
      return;
    }
    const r = result.structuredContent ?? JSON.parse(result.content[0].text);
    log(
      name,
      r.order?.id ?? r.confirmation ?? args.order ?? args.id ?? "",
      r.reason ?? r.order?.status ?? r.total ?? "ok",
    );
    return r;
  };
}
