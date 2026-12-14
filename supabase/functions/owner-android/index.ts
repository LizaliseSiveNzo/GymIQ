import {admin, authenticate} from '../_shared/launch.ts';
import {serveInstaller} from '../_shared/ownerAndroid.js';

Deno.serve((req: Request) => serveInstaller(req, authenticate, admin));
