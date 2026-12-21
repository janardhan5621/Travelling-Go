"""Small AWS integration layer for TravelGo. Configure IAM credentials outside source code."""
import os
from functools import lru_cache

@lru_cache(maxsize=1)
def s3_client():
    import boto3
    region = os.getenv("AWS_REGION") or os.getenv("AWS_DEFAULT_REGION", "ap-south-1")
    return boto3.client("s3", region_name=region)

def upload_booking_document(file_obj, object_key: str, content_type: str = "application/octet-stream"):
    bucket = os.getenv("TRAVELGO_S3_BUCKET")
    if not bucket:
        raise RuntimeError("Set TRAVELGO_S3_BUCKET before uploading to S3.")
    s3_client().upload_fileobj(file_obj, bucket, object_key,
                               ExtraArgs={"ContentType": content_type,
                                          "ServerSideEncryption": "AES256"})
    return {"bucket": bucket, "key": object_key}
