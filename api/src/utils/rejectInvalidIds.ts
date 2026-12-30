import express, { Application, NextFunction, Request, Response, Router } from 'express';
import mongoose from 'mongoose';

/**
 * Answers 400 when an ID in the URL is not a real ID, for every router already mounted on the app.
 * Without this the database lookup throws and each route reports it as a server error.
 */
export const rejectInvalidIds = (app: Application): void => {
  const routers: Router[] = app._router.stack.filter((layer: any) => layer.name === 'router').map((layer: any) => layer.handle);

  for (const router of new Set(routers)) {
    const paths = router.stack.map((layer: any) => String(layer.route?.path ?? ''));
    const names = paths.flatMap((path) => path.match(/:\w+/g) || []).map((name) => name.slice(1));

    for (const name of new Set(names.filter((n) => /^(id|rid|\w+Id)$/.test(n)))) {
      // express-async-errors wraps mounted routers, which hides their own .param()
      (express.Router as any).param.call(router, name, (_req: Request, res: Response, next: NextFunction, value: string) => {
        if (mongoose.isValidObjectId(value)) return next();
        res.status(400).json({ success: false, message: 'The provided ID is not valid.' });
      });
    }
  }
};
