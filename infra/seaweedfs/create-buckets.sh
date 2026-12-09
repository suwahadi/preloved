#!/bin/sh
set -eu

MASTER="${SEAWEED_MASTER:-seaweedfs:9333}"
BUCKETS="${SEAWEED_BUCKETS:-public-media private-media}"

for bucket in ${BUCKETS}; do
  echo "s3.bucket.create -name ${bucket}" | weed shell -master="${MASTER}" || true
done

echo "s3.bucket.list" | weed shell -master="${MASTER}"
