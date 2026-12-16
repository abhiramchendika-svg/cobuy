import type { Instrumentation } from "next";

/**
 * Logs every uncaught server error (pages, server actions, route handlers) through the
 * allow-list logger. Messages and stack traces are not logged, because they can contain
 * personal or financial values; the digest links the log line to what the user saw.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const { log, errorFields } = await import("./server/log");
  log("error", "request.error", {
    ...errorFields(err),
    route: context.routePath,
    routeType: context.routeType,
    method: request.method,
    requestId: typeof request.headers["x-request-id"] === "string" ? request.headers["x-request-id"] : undefined,
  });
};
