---
id: scale-dependencies.md
title: Scale Dependencies
---

# Scale Milvus Dependencies

Milvus relies on various dependencies such as MinIO, Kafka, Pulsar, and etcd. Scaling these components can enhance Milvus's adaptability to different requirements.

<div class="alert note">

For Milvus Operator users, refer to [Configure Object Storage with Milvus Operator](object_storage_operator.md), [Configure Meta Storage with Milvus Operator](meta_storage_operator.md), and [Configure Message Storage with Milvus Operator](message_storage_operator.md).

</div>

<div class="alert note">

The `helm upgrade` commands on this page use `--reset-then-reuse-values`, which requires Helm 3.14 or later. With this option, Helm resets the values to the defaults of the chart version set in `--version`, applies the values of your current release, and then applies the values from `-f` and `--set`. To find `<current-chart-version>`, run `helm list` and remove the `milvus-` prefix from the value in the `CHART` column. If you run `helm upgrade` with `-f` or `--set` but without `--reset-then-reuse-values` or `--reuse-values`, Helm does not keep the values that you set at install time.

The `helm` commands on this page use the chart repository alias `zilliztech`. If you have not added it, run `helm repo add zilliztech https://zilliztech.github.io/milvus-helm/` and `helm repo update`. If you added the same repository as `milvus`, use `milvus/milvus` instead of `zilliztech/milvus`.

</div>

## Scale MinIO

### Increase resources per MinIO pod

MinIO, an object storage system used by Milvus, can have its CPU and memory resources increased for each pod.

```yaml
# new-values.yaml
minio:
  resources:
     limits:
       cpu: 2
       memory: 8Gi
```

After saving the file, apply the changes with the following command:

```shell
helm upgrade <milvus-release> zilliztech/milvus --version <current-chart-version> --reset-then-reuse-values -f new-values.yaml
```

You can also increase the disk capacity for the MinIO cluster by manually changing the value of `spec.resources.requests.storage` for each MinIO Persistent Volume Claim (PVC). Note that your default storage class should allow volume expansion.

### Add an extra MinIO server pool (Recommended)

You are advised to add an extra MinIO server pool for your Milvus instance.

```yaml
# new-values.yaml
minio:
  zones: 2
```

After saving the file, apply the changes with the following command:

```shell
helm upgrade <milvus-release> zilliztech/milvus --version <current-chart-version> --reset-then-reuse-values -f new-values.yaml
```

This adds an additional server pool to your MinIO cluster, allowing Milvus to write to the MinIO server pool based on the free disk capacity of each server pool. For example, if a group of three pools has a total of 10 TiB free space distributed across the pools as follows:

|        | Free space | Write possibility |
|--------|------------|------------------|
| Pool A | 3 TiB      | 30% (3/10)       |
| Pool B | 2 TiB      | 20% (2/10)       |
| Pool C | 5 TiB      | 50% (5/10)       |

<div class="alert note">

MinIO does not automatically rebalance objects across new server pools. You can manually initiate a rebalance procedure with `mc admin rebalance` if needed.

</div>

## Kafka

### Increase resource per Kafka broker pod

Enhance the Kafka broker capacity by adjusting the CPU and memory resources for each broker pod.

```yaml
# new-values.yaml
kafka:
  resources:
     limits:
        cpu: 2
        memory: 12Gi
```

After saving the file, apply the changes with the following command:

```bash
helm upgrade <milvus-release> zilliztech/milvus --version <current-chart-version> --reset-then-reuse-values -f new-values.yaml
```

You can also increase the disk capacity for the Kafka cluster by manually changing the value of `spec.resources.requests.storage` for each Kafka Persistent Volume Claim (PVC). Ensure your default storage class allows volume expansion.

## Add an extra Kafka broker pool (Recommended)

You are advised to add an extra Kafka server pool for your Milvus instance.

```yaml
# new-values.yaml
kafka:
  replicaCount: 4
```

After saving the file, apply the changes with the following command:

```shell
helm upgrade <milvus-release> zilliztech/milvus --version <current-chart-version> --reset-then-reuse-values -f new-values.yaml
```

This will add an extra broker to your Kafka cluster. 

<div class="alert note">

Kafka does not automatically rebalance topics across all brokers. Manually rebalance topics/partitions across all Kafka brokers using `bin/kafka-reassign-partitions.sh` after logging into each Kafka broker pod if needed.

</div>

## Pulsar

Pulsar separates computation and storage. You can independently increase the capacity of Pulsar brokers (computation) and Pulsar bookies (storage).

## Increase resources per Pulsar broker pod

```yaml
# new-values.yaml
pulsarv3:
  broker:
    resources:
       limits:
         cpu: 4
         memory: 16Gi
```

After saving the file, apply the changes with the following command:

```shell
helm upgrade <milvus-release> zilliztech/milvus --version <current-chart-version> --reset-then-reuse-values -f new-values.yaml
```

## Increase resources per Pulsar bookie pod

```yaml
# new-values.yaml
pulsarv3:
  bookkeeper:
    resources:
       limits:
         cpu: 4
         memory: 16Gi
```

After saving the file, apply the changes with the following command:

```shell
helm upgrade <milvus-release> zilliztech/milvus --version <current-chart-version> --reset-then-reuse-values -f new-values.yaml
```

You can also increase the disk capacity for the Pulsar cluster by manually changing the value of `spec.resources.requests.storage` for each Pulsar bookie's Persistent Volume Claim (PVC). Note that your default storage class should allow volume expansion.

A Pulsar bookie pod has two types of storage: `journal` and `ledgers`. For the `journal` type of storage, consider using `ssd` or `gp3` as the storage class. Here's an example to specify storageclass for pulsar journal.
```
pulsarv3:
  bookkeeper:
    volumes:
      journal:
        size: 20Gi
        storageClassName: gp3
```

### Add an extra Pulsar broker pod

```yaml
# new-values.yaml
pulsarv3:
  broker:
    replicaCount: 3
```

After saving the file, apply the changes with the following command:

```shell
helm upgrade <milvus-release> zilliztech/milvus --version <current-chart-version> --reset-then-reuse-values -f new-values.yaml
```


### Add an extra Pulsar bookie pod (Recommended)

```yaml
# new-values.yaml
pulsarv3:
  bookkeeper:
    replicaCount: 3
```

After saving the file, apply the changes with the following command:

```shell
helm upgrade <milvus-release> zilliztech/milvus --version <current-chart-version> --reset-then-reuse-values -f new-values.yaml
```

## etcd

### Increase resources per etcd pod (recommended)

```yaml
# new-values.yaml
etcd:
  resources:
     limits:
       cpu: 2
       memory: 8Gi
```

After saving the file, apply the changes with the following command:

```shell
helm upgrade <milvus-release> zilliztech/milvus --version <current-chart-version> --reset-then-reuse-values -f new-values.yaml
```

### Add extra etcd pods

The total number of etcd pods should be in odd numbers.

```yaml
# new-values.yaml
etcd:
  replicaCount: 5
```

After saving the file, apply the changes with the following command:

```shell
helm upgrade <milvus-release> zilliztech/milvus --version <current-chart-version> --reset-then-reuse-values -f new-values.yaml
```
