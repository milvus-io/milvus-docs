---
id: manage-snapshots.md
title: "Manage Snapshots"
summary: "Learn how to create, list, describe, pin, restore, and drop snapshots and monitor restoration jobs."
beta: Milvus 3.0.x
---

# Manage Snapshots

In this guide, you will learn how to create and manage snapshots, including

- [Create a snapshot](#Create-snapshot),
- [List snapshots](#List-snapshots),
- [Describe a snapshot](#Describe-snapshot),
- [Pin/unpin snapshot data](#Pinunpin-snapshot-data),
- [Restore a snapshot](#Restore-snapshot),
- [Drop a snapshot](#Drop-snapshot),
- [Export a snapshot](#Export-a-snapshot),
- [Monitor export jobs](#Monitor-export-jobs),
- [Restore an external snapshot](#Restore-an-external-snapshot),
- [List restoration jobs](#List-restoration-jobs), and
- [Get restoration state](#Get-restoration-state).

## Create snapshot

Before creating a snapshot, you are advised to stop writing data to the target collection and call `flush()` to avoid possible data loss.

<div class="alert note">

Calling `flush()` is not mandatory but highly recommended to avoid data loss. If you skip this, the snapshot contains only the data that has already been flushed.

</div>

When naming a snapshot, use clear, descriptive names, such as `"daily_backup_20240101"` or `"v2.1_production_release"` and avoid generic terms, such as `"backup1"` and `"test"`. Use snapshot names wisely to distinguish snapshots across versions, environments, and stages.

You can also pass an optional `compactionProtectionSeconds` value: for that many seconds after creation, the segments referenced by the snapshot are protected from compaction, so the files backing the snapshot are not merged away by background compaction (useful, for example, before exporting the snapshot). The default `0` disables the protection.

The code examples below assume that you already have a collection named `my_collection`.

<div class="multipleCode">
    <a href="#python">Python</a>
    <a href="#java">Java</a>
    <a href="#go">Go</a>
    <a href="#javascript">NodeJS</a>
    <a href="#bash">cURL</a>
</div>

```python
from pymilvus import MilvusClient

client = MilvusClient(
    uri="http://localhost:19530",
    token="root:Milvus"
)

# Recommended: Flush data before creating snapshot to ensure all data is included
client.flush(collection_name="my_collection")

# Create snapshot for entire collection
client.create_snapshot(
    collection_name="my_collection",
    snapshot_name="backup_20240101",
    description="Daily backup for January 1st, 2024",
    compaction_protection_seconds=600
)
```

```java
// java
```

```go
import (
    "context"

    "github.com/milvus-io/milvus/client/v3/milvusclient"
)

client, err := milvusclient.New(context.Background(), &milvusclient.ClientConfig{
    Address:  "localhost:19530",
    Username: "root",
    Password: "Milvus",
})
if err != nil {
    panic(err)
}
defer client.Close(context.Background())

// Recommended: Flush data before creating snapshot to ensure all data is included
flushTask, err := client.Flush(context.Background(), milvusclient.NewFlushOption("my_collection"))
if err != nil {
    panic(err)
}
if err = flushTask.Await(context.Background()); err != nil {
    panic(err)
}

// Create snapshot
createOpt := milvusclient.NewCreateSnapshotOption("backup_20240101", "my_collection").
    WithDescription("Daily backup for January 1st, 2024")

err = client.CreateSnapshot(context.Background(), createOpt)
if err != nil {
    panic(err)
}
```

```javascript
// node.js
```

```bash
export CLUSTER_ENDPOINT="{{var.example_endpoint}}"
export TOKEN="{{var.example_token}}"

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/snapshots/create" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d '{
    "collectionName": "my_collection",
    "snapshotName": "backup_20240101",
    "description": "Daily backup for January 1st, 2024",
    "compactionProtectionSeconds": 600
}'
```

## List snapshots

You can list the names of the snapshots of a collection.

Snapshot names are unique within their collections, and multiple collections may use the same snapshot name, so the collection name is always required, both in SDK calls and RESTful API requests.

<div class="multipleCode">
    <a href="#python">Python</a>
    <a href="#java">Java</a>
    <a href="#go">Go</a>
    <a href="#javascript">NodeJS</a>
    <a href="#bash">cURL</a>
</div>

```python
# List snapshots of a collection
snapshots = client.list_snapshots(
    collection_name="my_collection"
)
```

```java
// java
```

```go
// Add this import to the same Go file for the following examples.
import "fmt"

// List snapshots for collection
listOpt := milvusclient.NewListSnapshotsOption("my_collection")

snapshots, err := client.ListSnapshots(context.Background(), listOpt)
if err != nil {
    panic(err)
}
fmt.Println(snapshots)
```

```javascript
// node.js
```

```bash
export CLUSTER_ENDPOINT="{{var.example_endpoint}}"
export TOKEN="{{var.example_token}}"

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/snapshots/list" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d '{
    "collectionName": "my_collection"
}'
```

In RESTful API responses, the list endpoint also returns a `snapshotSummaries` array alongside the snapshot names. Each summary carries the snapshot `name`, `description`, `createTs` (a hybrid timestamp), and `createUtcTs` (Unix milliseconds), ordered most recent first, so you can inspect snapshot metadata without describing each snapshot individually.

## Describe snapshot

You can get the detailed information about a specific snapshot.

<div class="multipleCode">
    <a href="#python">Python</a>
    <a href="#java">Java</a>
    <a href="#go">Go</a>
    <a href="#javascript">NodeJS</a>
    <a href="#bash">cURL</a>
</div>

```python
snapshot_info = client.describe_snapshot(
    snapshot_name="backup_20240101",
    collection_name="my_collection"
)

print(f"Snapshot: {snapshot_info.name}")
print(f"Collection: {snapshot_info.collection_name}")
print(f"Created: {snapshot_info.create_ts}")
print(f"Description: {snapshot_info.description}")
```

```java
// java
```

```go
describeOpt := milvusclient.NewDescribeSnapshotOption("backup_20240101", "my_collection")
resp, err := client.DescribeSnapshot(context.Background(), describeOpt)
if err != nil {
    panic(err)
}

fmt.Printf("Snapshot: %s\n", resp.GetName())
fmt.Printf("Collection: %s\n", resp.GetCollectionName())
fmt.Printf("Created at: %d\n", resp.GetCreateTs())
```

```javascript
// node.js
```

```bash
export CLUSTER_ENDPOINT="{{var.example_endpoint}}"
export TOKEN="{{var.example_token}}"

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/snapshots/describe" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d '{
    "collectionName": "my_collection",
    "snapshotName": "backup_20240101"
}'
```

The snapshot details include the partitions covered by the snapshot and, once the snapshot has been exported, the object-storage location of the snapshot metadata (returned as `s3Location` in the RESTful API response).

## Pin/unpin snapshot data

During restoration, you can pin a snapshot to temporarily protect its underlying data from garbage collection, and unpin it to release the data.

You can also set a time-to-live (TTL) duration for the pin operation so that the pinned data will be released when the duration expires.

<div class="multipleCode">
    <a href="#python">Python</a>
    <a href="#java">Java</a>
    <a href="#go">Go</a>
    <a href="#javascript">NodeJS</a>
    <a href="#bash">cURL</a>
</div>

```python
pin_id = client.pin_snapshot_data(
    snapshot_name="backup_20240101",
    collection_name="my_collection",
    ttl_seconds=3600,
)

client.unpin_snapshot_data(
    pin_id=pin_id
)
```

```java
// java
```

```go
pinID, err := client.PinSnapshotData(
    context.Background(),
    milvusclient.NewPinSnapshotDataOption("backup_20240101", "my_collection").WithTTL(3600),
)
if err != nil {
    panic(err)
}

defer func() {
    _ = client.UnpinSnapshotData(
        context.Background(),
        milvusclient.NewUnpinSnapshotDataOption(pinID),
    )
}()

// Do work with pinned snapshot data.
```

```javascript
// node.js
```

```bash
export CLUSTER_ENDPOINT="{{var.example_endpoint}}"
export TOKEN="{{var.example_token}}"

# The pin response carries the pinId that the unpin request needs
PIN_ID=$(curl --silent --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/snapshots/pin" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d '{
    "collectionName": "my_collection",
    "snapshotName": "backup_20240101",
    "ttlSeconds": 3600
}' | jq -r '.data.pinId')

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/snapshots/unpin" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d "{
    \"pinId\": \"${PIN_ID}\"
}"
```

## Restore snapshot

You can restore a snapshot to a new collection. This operation is asynchronous and returns a job ID for tracking the restoration progress.

The restoration uses a **copy-segment** mechanism instead of data import, which is more efficient because it

- directly copies segment files (binlogs, deltalogs, index files) from snapshot storage
- preserves field IDs and index IDs to ensure compatibility with existing data files
- avoids data rewriting and index rebuilding, resulting in significantly faster restore times, and
- ensures a 10- to 100-fold performance increase compared with traditional backup and restore methods

To restore a snapshot, do as follows:

<div class="multipleCode">
    <a href="#python">Python</a>
    <a href="#java">Java</a>
    <a href="#go">Go</a>
    <a href="#javascript">NodeJS</a>
    <a href="#bash">cURL</a>
</div>

```python
# Restore snapshot to new collection
job_id = client.restore_snapshot(
    snapshot_name="backup_20240101",
    collection_name="restored_collection",
)
```

```java
// java
```

```go
restoreOpt := milvusclient.NewRestoreSnapshotOption(
    "backup_20240101",     // snapshot name
    "my_collection",       // source collection holding the snapshot
    "restored_collection", // target collection
)

jobID, err := client.RestoreSnapshot(context.Background(), restoreOpt)
if err != nil {
    panic(err)
}

fmt.Println(jobID)
```

```javascript
// node.js
```

```bash
export CLUSTER_ENDPOINT="{{var.example_endpoint}}"
export TOKEN="{{var.example_token}}"

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/snapshots/restore" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d '{
    "sourceCollectionName": "my_collection",
    "targetCollectionName": "restored_collection",
    "snapshotName": "backup_20240101"
}'
```

For details on monitoring the progress of a restoration job, refer to [Get restoration state](#Get-restoration-state).

## Drop snapshot

You can drop a snapshot if it is no longer needed. You are advised to remove old snapshots regularly to save storage.

<div class="multipleCode">
    <a href="#python">Python</a>
    <a href="#java">Java</a>
    <a href="#go">Go</a>
    <a href="#javascript">NodeJS</a>
    <a href="#bash">cURL</a>
</div>

```python
client.drop_snapshot(
    snapshot_name="backup_20240101",
    collection_name="my_collection"
)
```

```java
// java
```

```go
dropOpt := milvusclient.NewDropSnapshotOption("backup_20240101", "my_collection")
err = client.DropSnapshot(context.Background(), dropOpt)
if err != nil {
    panic(err)
}
```

```javascript
// node.js
```

```bash
export CLUSTER_ENDPOINT="{{var.example_endpoint}}"
export TOKEN="{{var.example_token}}"

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/snapshots/drop" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d '{
    "collectionName": "my_collection",
    "snapshotName": "backup_20240101"
}'
```

## Export a snapshot

A snapshot manifest lives in the same object storage as the source collection and is garbage-collected together with the collection. To keep snapshot data beyond that, you can export a snapshot, together with every data file it references, as a self-contained bundle to an object-storage path. The exported bundle

- is portable: you can restore it on the same cluster later, or transfer the storage to another cluster and restore it there, and
- survives the source snapshot or collection being dropped.

The export runs as an asynchronous job and returns a job ID. Note that snapshots of external collections cannot be exported.

| Parameter | Description |
| --- | --- |
| `collectionName` | Name of the collection that holds the snapshot. |
| `snapshotName` | Name of the snapshot to export. |
| `targetS3Path` | Target path for the exported bundle, relative to the target bucket, such as `"exported/my_collection/"`. A full URI such as `"s3://<bucket>/<path>/"` is also accepted, provided the bucket matches the target storage configuration. |
| `externalSpec` | Optional. A JSON string with `extfs` settings (cloud provider, region, credentials) for a target storage other than the instance's own. Omit it to export within the instance's object storage. |

<div class="multipleCode">
    <a href="#python">Python</a>
    <a href="#java">Java</a>
    <a href="#go">Go</a>
    <a href="#javascript">NodeJS</a>
    <a href="#bash">cURL</a>
</div>

```python
# Note: pymilvus does not expose snapshot export yet.
# Use the RESTful API or the Go SDK.
```

```java
// java
```

```go
exportOpt := milvusclient.NewExportSnapshotOption(
    "backup_20240101",           // snapshot name
    "my_collection",             // source collection holding the snapshot
    "exported/my_collection/",   // target path for the exported bundle
)

jobID, err := client.ExportSnapshot(context.Background(), exportOpt)
if err != nil {
    panic(err)
}

fmt.Println(jobID)
```

```javascript
// node.js
```

```bash
export CLUSTER_ENDPOINT="{{var.example_endpoint}}"
export TOKEN="{{var.example_token}}"

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/jobs/snapshot/export" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d '{
    "collectionName": "my_collection",
    "snapshotName": "backup_20240101",
    "targetS3Path": "exported/my_collection/"
}'
```

For details on tracking the export progress, refer to [Monitor export jobs](#Monitor-export-jobs).

## Monitor export jobs

Once you have an export job ID, you can use it to retrieve the export progress and result.

<div class="multipleCode">
    <a href="#python">Python</a>
    <a href="#java">Java</a>
    <a href="#go">Go</a>
    <a href="#javascript">NodeJS</a>
    <a href="#bash">cURL</a>
</div>

```python
# Note: pymilvus does not expose export job monitoring yet.
# Use the RESTful API or the Go SDK.
```

```java
// java
```

```go
stateOpt := milvusclient.NewGetExportSnapshotStateOption(jobID)
state, err := client.GetExportSnapshotState(context.Background(), stateOpt)
if err != nil {
    panic(err)
}

fmt.Printf("State: %s, Progress: %d%%\n", state.GetState().String(), state.GetProgress())
if state.GetState().String() == "ExportSnapshotCompleted" {
    fmt.Printf("Metadata URI: %s\n", state.GetSnapshotMetadataUri())
    fmt.Printf("Files copied: %d/%d, Bytes: %d\n",
        state.GetCopiedFiles(), state.GetTotalFiles(), state.GetTotalBytes())
}
```

```javascript
// node.js
```

```bash
export CLUSTER_ENDPOINT="{{var.example_endpoint}}"
export TOKEN="{{var.example_token}}"

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/jobs/snapshot/export/describe" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d '{
    "jobId": "12345"
}'
```

The export state moves through `ExportSnapshotPending`, `ExportSnapshotExecuting`, and `ExportSnapshotCompleted`, or ends with `ExportSnapshotFailed` and a failure reason. Once completed, the response also includes the number of copied files (`copiedFiles`/`totalFiles`), the referenced bytes (`totalBytes`), and, most importantly, the `snapshotMetadataURI` of the exported snapshot metadata file, which you need to restore the bundle later.

## Restore an external snapshot

You can restore a snapshot from an exported bundle to a new collection. Pass the `snapshotMetadataURI` reported by the completed export job (see [Monitor export jobs](#Monitor-export-jobs)). This operation is asynchronous and returns a job ID that you can track with the same restoration-state APIs used for ordinary restores.

Because an exported bundle is portable, this is also the path for cross-cluster recovery: export the snapshot on the source cluster, make the exported storage reachable from the target cluster, and restore it there.

- If the metadata URI points to the object storage of the current instance (same bucket and endpoint), you can omit `externalSpec`.
- Otherwise, pass `externalSpec` — a JSON string with `extfs` settings (cloud provider, region, credentials) describing the external storage that holds the bundle.

| Parameter | Description |
| --- | --- |
| `targetCollectionName` | Name of the new collection to restore into. It must not exist. |
| `snapshotMetadataURI` | URI of the exported snapshot metadata file, from the completed export job. |
| `externalSpec` | Optional. A JSON string with `extfs` settings for the external storage that holds the bundle. Omit it when the URI is on the instance's own storage. |

<div class="multipleCode">
    <a href="#python">Python</a>
    <a href="#java">Java</a>
    <a href="#go">Go</a>
    <a href="#javascript">NodeJS</a>
    <a href="#bash">cURL</a>
</div>

```python
# Note: pymilvus does not expose external snapshot restoration yet.
# Use the RESTful API or the Go SDK.
```

```java
// java
```

```go
restoreOpt := milvusclient.NewRestoreExternalSnapshotOption(
    "restored_collection",                     // target collection (must not exist)
    snapshotMetadataURI,                       // from the completed export job
)

jobID, err := client.RestoreExternalSnapshot(context.Background(), restoreOpt)
if err != nil {
    panic(err)
}

fmt.Println(jobID)
```

```javascript
// node.js
```

```bash
export CLUSTER_ENDPOINT="{{var.example_endpoint}}"
export TOKEN="{{var.example_token}}"

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/jobs/snapshot/restore_external" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d '{
    "targetCollectionName": "restored_collection",
    "snapshotMetadataURI": "<snapshot_metadata_uri>"
}'
```

For details on monitoring the progress of the restoration job, refer to [Get restoration state](#Get-restoration-state).

## List restoration jobs

You can use this API to get a list of snapshot restoration jobs, including both ordinary and external snapshot restores. When you pass a collection name, only jobs whose target is that collection are returned; otherwise all restoration jobs are listed.

<div class="multipleCode">
    <a href="#python">Python</a>
    <a href="#java">Java</a>
    <a href="#go">Go</a>
    <a href="#javascript">NodeJS</a>
    <a href="#bash">cURL</a>
</div>

```python
# List all restore jobs
jobs = client.list_restore_snapshot_jobs()

for job in jobs:
    print(f"Job {job.job_id}: {job.snapshot_name} -> Collection {job.collection_id}")
    print(f"  State: {job.state}, Progress: {job.progress}%")

# List restore jobs for a specific collection
jobs = client.list_restore_snapshot_jobs(collection_name="my_collection")
```

```java
// java
```

```go
// List all restore jobs
jobsOpt := milvusclient.NewListRestoreSnapshotJobsOption()
jobs, err := client.ListRestoreSnapshotJobs(context.Background(), jobsOpt)
if err != nil {
    panic(err)
}

for _, job := range jobs {
    fmt.Printf("Job %d: %s -> Collection %s\n",
        job.GetJobId(), job.GetSnapshotName(), job.GetCollectionName())
    fmt.Printf("  State: %s, Progress: %d%%\n",
        job.GetState(), job.GetProgress())
}

// List restore jobs for a specific collection
jobsOpt = milvusclient.NewListRestoreSnapshotJobsOption().
    WithCollectionName("my_collection")
jobs, err = client.ListRestoreSnapshotJobs(context.Background(), jobsOpt)
if err != nil {
    panic(err)
}
for _, job := range jobs {
    fmt.Printf("Job %d: %s -> Collection %s\n",
        job.GetJobId(), job.GetSnapshotName(), job.GetCollectionName())
}
```

```javascript
// node.js
```

```bash
export CLUSTER_ENDPOINT="{{var.example_endpoint}}"
export TOKEN="{{var.example_token}}"

# List all restore jobs
curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/jobs/snapshot/list" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d '{}'

# List restore jobs for a specific collection
curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/jobs/snapshot/list" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d '{
    "collectionName": "my_collection"
}'
```

## Get restoration state

Once you have a restoration job ID, you can use it to retrieve restoration progress.

<div class="multipleCode">
    <a href="#python">Python</a>
    <a href="#java">Java</a>
    <a href="#go">Go</a>
    <a href="#javascript">NodeJS</a>
    <a href="#bash">cURL</a>
</div>

```python
state = client.get_restore_snapshot_state(job_id=12345)

print(f"Job ID: {state.job_id}")
print(f"Snapshot Name: {state.snapshot_name}")
print(f"Collection ID: {state.collection_id}")
print(f"State: {state.state}")
print(f"Progress: {state.progress}%")
if state.state == "RestoreSnapshotFailed":
    print(f"Failure Reason: {state.reason}")
print(f"Time Cost: {state.time_cost}ms")
```

```java
// java
```

```go
stateOpt := milvusclient.NewGetRestoreSnapshotStateOption(12345)
state, err := client.GetRestoreSnapshotState(context.Background(), stateOpt)
if err != nil {
    panic(err)
}

fmt.Printf("Job ID: %d\n", state.GetJobId())
fmt.Printf("Snapshot Name: %s\n", state.GetSnapshotName())
fmt.Printf("Collection: %s\n", state.GetCollectionName())
fmt.Printf("State: %s\n", state.GetState())
fmt.Printf("Progress: %d%%\n", state.GetProgress())
if state.GetState().String() == "RestoreSnapshotFailed" {
    fmt.Printf("Failure Reason: %s\n", state.GetReason())
}
fmt.Printf("Time Cost: %dms\n", state.GetTimeCost())
```

```javascript
// node.js
```

```bash
export CLUSTER_ENDPOINT="{{var.example_endpoint}}"
export TOKEN="{{var.example_token}}"

curl --request POST \
--url "${CLUSTER_ENDPOINT}/v2/vectordb/jobs/snapshot/describe" \
--header "Authorization: Bearer ${TOKEN}" \
--header "Content-Type: application/json" \
--header "Request-Timeout: 10" \
-d '{
    "jobId": "12345"
}'
```
