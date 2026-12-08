---
id: batch-search.md
title: "Batch Search"
summary: "Run an ordered batch of independent vector searches across collections and databases in a single request."
---

<!-- TODO(feature status): Batch Search is the ExecuteDQL API tracked in milvus-io/milvus#41791
     (server implementation milvus-io/milvus#55472, wire contract milvus-io/milvus-proto#701).
     At drafting time the server PR targeted master and was not merged; no tagged release
     carries the feature yet. Do NOT port this page to a version branch until a tagged
     release ships the endpoint. Once it ships: re-verify every request/response shape and
     default value against a live server, add the `beta: Milvus x.y.z` frontmatter badge,
     and add SDK tabs (pymilvus execute_dql is tracked in milvus-io/pymilvus#3948). -->

# Batch Search

Retrieval pipelines often need many independent searches as part of one logical step: fanning a query out over several collections, running the same collection under different filters, or reading collections that live in different [databases](manage_databases.md). Issuing each search separately costs one network round trip per search and leaves ordering, throttling, and error handling to the client.

Batch Search submits all of them in a single request. You send an ordered list of ordinary [vector search](single-vector-search.md) requests, and Milvus executes each one through the same path as a standalone search — including per-request authorization and quota checks — then returns one result per request, in input order. The wire API is the `ExecuteDQL` method on the `MilvusService` gRPC service and, over REST, `POST /v2/vectordb/entities/execute_dql`.

Every request in the batch stays fully independent:

- Each request targets its own collection, filter, Top-K, and database. One batch can mix collections with different schemas, vector dimensions, and metrics.
- Results are returned per request, in input order. Milvus does not merge, re-rank, or deduplicate results across requests — to fuse results from multiple searches over a single collection, use [Hybrid Search](multi-vector-search.md) instead.
- A request that fails, times out, or is throttled does not affect its siblings: it fails alone, and the rest of the batch completes.

## Limits

- **Batch size:** A batch accepts at most `proxy.maxTaskNum` requests (default `1024`).
- **Response size:** The response is capped at the smaller of `quotaAndLimits.limits.maxOutputSize` (default `100 MiB`) and `proxy.grpc.serverMaxSendSize`. Exceeding the cap fails the whole batch with error code `1102`, and Milvus stops dispatching and cancels the requests still in flight.
- **Concurrent batches:** A proxy runs at most `proxy.executeDQL.maxTaskNum` batches at once (default `64`, counting executing and waiting batches). Over REST, a batch rejected because the queue is full returns HTTP `429` with `Retry-After: 1`.
- **Per-batch concurrency:** By default Milvus executes up to four requests of a batch concurrently. The `maxConcurrency` request field raises this, bounded by `proxy.executeDQL.maxConcurrencyPerTask` (default `16`).
- **Privileges:** Each request needs the ordinary Search privilege on its own target. A request whose target the caller cannot search fails alone and does not reveal whether sibling targets exist.
- **Retries:** A request that Milvus throttles for service rate limits is retried within the batch execution budget, up to 10 attempts with exponential backoff between 200 ms and 3 s.

## How it works

1. **Envelope validation.** Milvus validates the whole batch before dispatching any request. An empty `requests` list, an entry that does not carry a `search` operation, or a negative `timeoutMs` rejects the batch: the response carries a non-zero `code` and omits `data`.
2. **Ordinary search per request.** Each `search` entry runs the standalone search path — database resolution, authentication, collection privileges, quota checks, hooks, and an access log entry per request — so batch searches honor the same rules as ordinary searches.
3. **Ordered results.** The response `data` array aligns one-to-one with the `requests` array: entry *n* is the outcome of request *n*, regardless of which request finished first.
4. **Database resolution.** Databases resolve per request in precedence order:
   - REST: the request's `dbName` field, then the batch's top-level `dbName` field, then the `DB-Name` header, then `default`.
   - gRPC: the `db_name` field of the entry's `SearchRequest`, then the `dbname` RPC metadata, then `default`.

## Run a batch search

The examples below use two collections that hold products: `products` in the default database, and `archived_products` in a separate database named `support`. All brands, vectors, and result values are synthetic example data. Expand the following section to create both collections and the database.

<details>

<summary>Set up the example collections</summary>

```bash
export CLUSTER_ENDPOINT="http://localhost:19530"
export TOKEN="root:Milvus"

# Create the second database that holds archived products.
curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/databases/create" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
-d '{"dbName": "support"}'

# {"code": 0}

# Create and load the two collections. Both use a 2-dim FLOAT_VECTOR
# field with an IP metric, so inner products are comparable.
curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/collections/create" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
-d '{
    "collectionName": "products",
    "schema": {
        "autoId": false,
        "fields": [
            {"fieldName": "id", "dataType": "Int64", "isPrimary": true},
            {"fieldName": "brand", "dataType": "VarChar", "elementTypeParams": {"max_length": "64"}},
            {"fieldName": "embedding", "dataType": "FloatVector", "elementTypeParams": {"dim": "2"}}
        ]
    },
    "indexParams": [
        {"fieldName": "embedding", "indexType": "AUTOINDEX", "metricType": "IP"}
    ]
}'

# {"code": 0}

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/collections/create" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
-d '{
    "dbName": "support",
    "collectionName": "archived_products",
    "schema": {
        "autoId": false,
        "fields": [
            {"fieldName": "id", "dataType": "Int64", "isPrimary": true},
            {"fieldName": "brand", "dataType": "VarChar", "elementTypeParams": {"max_length": "64"}},
            {"fieldName": "embedding", "dataType": "FloatVector", "elementTypeParams": {"dim": "2"}}
        ]
    },
    "indexParams": [
        {"fieldName": "embedding", "indexType": "AUTOINDEX", "metricType": "IP"}
    ]
}'

# {"code": 0}

# Insert a few rows into each collection and load both.
curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/entities/insert" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
-d '{
    "collectionName": "products",
    "data": [
        {"id": 1, "brand": "Brand A", "embedding": [0.9, 0.1]},
        {"id": 2, "brand": "Brand A", "embedding": [0.8, 0.2]},
        {"id": 3, "brand": "Brand B", "embedding": [0.1, 0.9]}
    ]
}'

# {"code": 0, "insertCount": 3, "insertIds": [1, 2, 3]}

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/entities/insert" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
-d '{
    "dbName": "support",
    "collectionName": "archived_products",
    "data": [
        {"id": 11, "brand": "Brand A", "embedding": [0.85, 0.15]}
    ]
}'

# {"code": 0, "insertCount": 1, "insertIds": [11]}

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/collections/load" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
-d '{"collectionName": "products"}'

# {"code": 0}

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/collections/load" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
-d '{"dbName": "support", "collectionName": "archived_products"}'

# {"code": 0}
```

</details>

### Submit the batch

The batch below runs four searches in one call: two filters over `products`, one search in the `support` database, and one filter that matches nothing. `maxConcurrency: 2` lets two requests of the batch run at the same time, and `timeoutMs` bounds the whole batch at 10 seconds.

```bash
curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/entities/execute_dql" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
-d '{
    "maxConcurrency": 2,
    "timeoutMs": 10000,
    "requests": [
        {
            "search": {
                "collectionName": "products",
                "data": [[0.1, 0.9]],
                "annsField": "embedding",
                "limit": 3,
                "filter": "brand == \"Brand A\"",
                "outputFields": ["brand"]
            }
        },
        {
            "search": {
                "dbName": "support",
                "collectionName": "archived_products",
                "data": [[0.15, 0.85]],
                "annsField": "embedding",
                "limit": 3,
                "outputFields": ["brand"]
            }
        },
        {
            "search": {
                "collectionName": "products",
                "data": [[0.5, 0.5]],
                "annsField": "embedding",
                "limit": 3,
                "filter": "brand == \"No Such Brand\""
            }
        }
    ]
}'
```

Each `search` entry takes the same request body as the [standalone search endpoint](single-vector-search.md), plus an optional `dbName` that points the entry at a database other than the batch default.

### Read the response

The response returns one entry per request, in input order. A successful entry repeats the native search response under `search`; a query that legitimately matches nothing still succeeds, with an empty result list:

```json
{
    "code": 0,
    "data": [
        {
            "code": 0,
            "search": {
                "code": 0,
                "cost": 0,
                "data": [
                    {"id": 1, "brand": "Brand A", "distance": 0.82},
                    {"id": 2, "brand": "Brand A", "distance": 0.26}
                ],
                "topks": [2]
            }
        },
        {
            "code": 0,
            "search": {
                "code": 0,
                "cost": 0,
                "data": [
                    {"id": 11, "brand": "Brand A", "distance": 0.85}
                ],
                "topks": [1]
            }
        },
        {
            "code": 0,
            "search": {
                "code": 0,
                "cost": 0,
                "data": [],
                "topks": [0]
            }
        }
    ]
}
```

The entry `code` describes the batch item, not the search itself:

- `code: 0` — the request succeeded; `search` carries the native search response, including its own `code`, `data`, and `topks`.
- non-zero `code` — the request failed, timed out, or was refused; the entry carries a `message`, and `search` is omitted. Sibling entries are unaffected.

## Timeouts and cancellation

`timeoutMs` sets one execution budget shared by the whole batch, counted from the moment Milvus receives it:

- When the budget expires while the connection is still open, the response returns the requests that completed normally and fills every unfinished or unstarted slot with code `10001`. For example, `"timeoutMs": 0` expires the budget immediately, so a fresh batch of two requests returns two `10001` entries.
- Over REST, the `Request-Timeout` header acts as a hard transport deadline: passing both `timeoutMs` and `Request-Timeout` makes the header the deadline, and an expired header returns HTTP `408`. Without either value, the batch inherits `proxy.http.requestTimeoutMs` (default `30000` ms).
- Over gRPC, the batch has no server-side execution budget by default and inherits the deadline of the client's RPC context.

To cancel a running batch, use the request cancellation API: Milvus stops dispatching, cancels queued and in-flight requests, and returns an empty result list with code `3002`. While the batch runs, the request listing API shows one `ExecuteDQL` entry for the batch.

## Configuration

The defaults below come from the server configuration; see [Proxy Configurations](configure_proxy.md) for details.

| Parameter | Default | Description |
|---|---|---|
| `proxy.executeDQL.maxTaskNum` | `64` | Number of batches a proxy runs and queues concurrently. Requests rejected because the queue is full return HTTP `429` with `Retry-After: 1` over REST. |
| `proxy.executeDQL.maxConcurrencyPerTask` | `16` | Upper bound on how many requests of one batch run concurrently. Values below `1` fall back to `1`. |
| `proxy.maxTaskNum` | `1024` | Maximum number of requests in one batch. |
| `quotaAndLimits.limits.maxOutputSize` | `104857600` (100 MiB) | Default response size budget. See [Quota and Limits Configurations](configure_quotaandlimits.md). |
| `proxy.http.requestTimeoutMs` | `30000` | REST execution budget when the batch sets no `timeoutMs` and no `Request-Timeout` header. |

## FAQ

### How does Batch Search differ from Hybrid Search?

[Hybrid Search](multi-vector-search.md) runs multiple searches over one collection and fuses their candidates into a single ranked result list. Batch Search runs independent searches that keep their own result lists, and it allows the searches to target different collections and databases. Use Hybrid Search to combine retrieval signals; use Batch Search to save round trips and centralize throttling and error handling.

### What happens when one request in the batch fails?

It fails alone. The response keeps the successful siblings in their original positions, and the failed entry carries a non-zero `code` with a `message` instead of a `search` field. The whole batch fails together only for batch-level problems: an invalid envelope, a size over the response cap, or an expired transport deadline.
