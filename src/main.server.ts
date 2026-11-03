import { BootstrapContext, bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { config } from './app/app.config.server';

// Build-time entry: the CLI renders each prerendered route with this (outputMode
// "static" in angular.json). No server ships; see app.routes.server.ts.
const bootstrap = (context: BootstrapContext) => bootstrapApplication(App, config, context);

export default bootstrap;
