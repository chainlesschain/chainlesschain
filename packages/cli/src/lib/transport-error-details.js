import { types } from "node:util";

const NAMES = new Set([
  "Error",
  "TypeError",
  "AggregateError",
  "AbortError",
  "TimeoutError",
  "ConnectTimeoutError",
  "HeadersTimeoutError",
  "BodyTimeoutError",
  "SocketError",
  "RequestAbortedError",
  "ClientDestroyedError",
  "ClientClosedError",
]);
const CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EPIPE",
  "ERR_TLS_CERT_ALTNAME_INVALID",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "CERT_HAS_EXPIRED",
  "ABORT_ERR",
  "UND_ERR_SOCKET",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_ABORTED",
  "UND_ERR_DESTROYED",
  "UND_ERR_CLOSED",
  "UND_ERR_REQ_CONTENT_LENGTH_MISMATCH",
  "UND_ERR_RES_CONTENT_LENGTH_MISMATCH",
]);
const CONNECT_FAILURES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
]);
const STREAM_FAILURE_CATEGORIES = new Set([
  "upstream_failure",
  "quota_exhausted",
  "rate_limited",
  "unknown",
]);
const beforeDispatch = new WeakSet();
const unknownOutcome = new WeakSet();

/** Call only at the initial fetch boundary, before reading any response. */
export function markProviderConnectFailure(error) {
  const details = transportErrorDetails(error);
  if (details && CONNECT_FAILURES.has(details.causeCode || details.code))
    beforeDispatch.add(error);
  else markUnknownProviderOutcome(error);
  return error;
}

export function markUnknownProviderOutcome(error) {
  if (error && typeof error === "object") {
    beforeDispatch.delete(error);
    unknownOutcome.add(error);
  }
  return error;
}

export function providerRequestWasNotSent(error) {
  return beforeDispatch.has(error);
}

export function describeProviderFailure(error, providerDetails) {
  const status = data(error, "status");
  if (
    providerDetails ||
    (Number.isInteger(status) && status >= 400 && status <= 599)
  )
    return { stage: "provider_request", request_state: "response_received" };
  if (!unknownOutcome.has(error) && !transportErrorDetails(error)) return null;
  return {
    stage: "request_transport",
    request_state: providerRequestWasNotSent(error) ? "not_sent" : "unknown",
  };
}

/** Evidence for the usage ledger, without upstream text or request identifiers. */
export function snapshotProviderFailure(error, providerDetails) {
  const failure = describeProviderFailure(error, providerDetails);
  if (!failure) return undefined;
  const transport = transportErrorDetails(error);
  return projectProviderFailure({
    ...failure,
    http_status: data(error, "status"),
    transport_code: transport?.causeCode || transport?.code,
    stream_category: data(providerDetails, "category"),
    output_received: data(providerDetails, "outputReceived"),
  });
}

/** Project again when persisting supplied events or reading historical rows. */
export function projectProviderFailure(value) {
  const stage = data(value, "stage");
  const requestState = data(value, "request_state");
  if (stage === "provider_request" && requestState === "response_received") {
    const status = data(value, "http_status");
    const category = data(value, "stream_category");
    const outputReceived = data(value, "output_received");
    return {
      stage,
      request_state: requestState,
      ...(Number.isInteger(status) && status >= 400 && status <= 599
        ? { http_status: status }
        : {}),
      ...(STREAM_FAILURE_CATEGORIES.has(category)
        ? {
            stream_category: category,
            ...(typeof outputReceived === "boolean"
              ? { output_received: outputReceived }
              : {}),
          }
        : {}),
    };
  }
  if (
    stage === "request_transport" &&
    (requestState === "not_sent" || requestState === "unknown")
  ) {
    const code = data(value, "transport_code");
    return {
      stage,
      request_state: requestState,
      ...(CODES.has(code) ? { transport_code: code } : {}),
    };
  }
  return undefined;
}

// Never invoke accessors, coercion hooks or Proxy traps. Native Error.name is
// inherited, so inspect a bounded number of prototype data descriptors.
function data(object, key) {
  for (let depth = 0; depth < 4 && object !== null; depth++) {
    if (typeof object !== "object" || types.isProxy(object)) return undefined;
    const descriptor = Object.getOwnPropertyDescriptor(object, key);
    if (descriptor) return "value" in descriptor ? descriptor.value : undefined;
    object = Object.getPrototypeOf(object);
  }
  return undefined;
}

/** Optional diagnostic projection only: no messages, endpoints or request data. */
export function transportErrorDetails(error) {
  try {
    const name = data(error, "name");
    const code = data(error, "code");
    let causeCode;
    const seen = new Set([error]);
    let cause = error;
    for (let depth = 0; depth < 4; depth++) {
      cause = data(cause, "cause");
      if (!cause || seen.has(cause)) break;
      seen.add(cause);
      const value = data(cause, "code");
      if (CODES.has(value)) {
        causeCode = value;
        break;
      }
    }
    if (!CODES.has(code) && !causeCode) return undefined;
    return {
      kind: "transport",
      ...(NAMES.has(name) ? { name } : {}),
      ...(CODES.has(code) ? { code } : {}),
      ...(causeCode ? { causeCode } : {}),
    };
  } catch {
    // Diagnostics must never replace the original error or exit outcome.
    return undefined;
  }
}
