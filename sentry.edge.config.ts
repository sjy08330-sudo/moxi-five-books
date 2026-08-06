import * as Sentry from "@sentry/nextjs";
Sentry.init({dsn:process.env.NEXT_PUBLIC_SENTRY_DSN,tracesSampleRate:.05,sendDefaultPii:false,beforeSend(event){if(event.request){delete event.request.cookies;delete event.request.data;delete event.request.headers;}return event;}});
