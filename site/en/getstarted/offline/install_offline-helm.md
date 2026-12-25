---
id: install_offline-helm.md
summary: Learn how to install Milvus on Kubernetes offline.
title: Install Milvus Offline with Helm Charts
deprecate: true
---

# Install Milvus Offline with Helm Charts

This topic describes how to install Milvus with Helm charts in an offline environment. 

Installation of Milvus might fail due to image loading errors. You can install Milvus in an offline environment to avoid such problem.

## Download files and images

To install Milvus offline, you need to pull and save all images in an online environment first, and then transfer them to the target host and load them manually.

1. Add and update Milvus Helm repository locally.

```
helm repo add zilliztech https://zilliztech.github.io/milvus-helm/
helm repo update
```

2. Get a Kubernetes manifest.

- For Milvus standalone:

```
helm template my-release --set cluster.enabled=false --set etcd.replicaCount=1 --set minio.mode=standalone --set pulsarv3.enabled=false zilliztech/milvus --version {{var.milvus_helm_chart_version}} > milvus_manifest.yaml
```

- For Milvus cluster:

```cluster
helm template my-release zilliztech/milvus --version {{var.milvus_helm_chart_version}} > milvus_manifest.yaml
```

If you want to change multiple configurations, you can download a [`values.yaml`](https://github.com/zilliztech/milvus-helm/blob/milvus-{{var.milvus_helm_chart_version}}/charts/milvus/values.yaml) file, specify configurations in it, and generate a manifest based on it.

```bash
wget https://raw.githubusercontent.com/zilliztech/milvus-helm/milvus-{{var.milvus_helm_chart_version}}/charts/milvus/values.yaml
helm template -f values.yaml my-release zilliztech/milvus --version {{var.milvus_helm_chart_version}} > milvus_manifest.yaml
```

3. Download requirement and script files.

```
$ wget https://raw.githubusercontent.com/milvus-io/milvus/v{{var.milvus_release_tag}}/deployments/offline/requirements.txt
$ wget https://raw.githubusercontent.com/milvus-io/milvus/v{{var.milvus_release_tag}}/deployments/offline/save_image.py
```

4. Pull and save images.

```
pip3 install -r requirements.txt PyYAML
python3 save_image.py --manifest milvus_manifest.yaml
```

<div class="alert note">
The images are stored in the <code>/images</code> folder.
</div>

5. Load the images.

```
cd images/
for image in $(find . -type f -name "*.tar.gz") ; do gunzip -c $image | docker load; done
```

## Install Milvus offline

Having transferred the images to the target host, run the following command to install Milvus offline.

```
kubectl apply -f milvus_manifest.yaml
```

## Uninstall Milvus

To uninstall Milvus, run the following command.

```
kubectl delete -f milvus_manifest.yaml
```

## What's next

Having installed Milvus, you can:

- Check [Hello Milvus](quickstart.md) to run an example code with different SDKs to see what Milvus can do.

- Learn the basic operations of Milvus:
  - [Manage Collections](manage-collections.md)
  - [Manage Partitions](manage-partitions.md)
  - [Insert, Upsert & Delete](insert-update-delete.md)
  - [Single-Vector Search](single-vector-search.md)
  - [Hybrid Search](multi-vector-search.md)

- To upgrade a Milvus release that was installed with an earlier version, follow [Upgrade Milvus Cluster with Helm Chart](upgrade_milvus_cluster-helm.md). That guide covers upgrading from 2.6.x to v{{var.milvus_release_version}}.
- [Scale your Milvus cluster](scaleout.md).
- [Monitor Milvus with Prometheus](monitor.md).
