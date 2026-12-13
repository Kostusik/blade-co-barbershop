import net from 'node:net';

/** Resolves to true when something already listens on localhost:port (IPv4 or IPv6). */
export const portOpen = (port) =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host: 'localhost' });
    socket.setTimeout(1000, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    function done(open) {
      socket.destroy();
      resolve(open);
    }
  });
