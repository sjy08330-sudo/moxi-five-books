import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0.1,
  sendDefaultPii: false,
  beforeSend(event) {
    if (event.request) { delete event.request.cookies; delete event.request.data; }
    if (event.extra) for (const key of ["email","prompt","content","chapter","password","token"]) delete event.extra[key];
    event.breadcrumbs?.forEach((breadcrumb) => { if (breadcrumb.data) for (const key of ["email","prompt","content","chapter","password","token"]) delete breadcrumb.data[key]; });
    return event;
  },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
