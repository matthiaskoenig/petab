// A worker of the pool of the fit: the worker of the npm package of sbmlsim-core (`worker.mjs`),
// which runs the engine on the models the pool posts to it. A module of the app, so the build
// bundles it as a worker of its own.

import "sbmlsim-core/worker";
