// Preloaded with `node --import` by start.sh so the review server listens on 127.0.0.1 only. The app itself calls
// `serve({ port })`, which would otherwise listen on every network interface of this machine.
import net from "node:net";

const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function patchedListen(...args) {
	const [first, ...rest] = args;
	const isPort = typeof first === "number" || (typeof first === "string" && /^\d+$/.test(first));
	if (isPort && typeof rest[0] !== "string") return listen.call(this, first, "127.0.0.1", ...rest);
	return listen.apply(this, args);
};
