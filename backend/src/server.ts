import { createApp } from './app.ts';
import { config } from './config.ts';

createApp().listen(config.port, () => {
  console.log(JSON.stringify({ type: 'start', port: config.port, nodeEnv: config.nodeEnv }));
});
