# TravelGo — Flask + AWS Travel Booking Web Application

TravelGo is a college-project web application for searching and managing demo travel bookings. It uses HTML/CSS/JavaScript for the frontend, Python Flask for the web backend, SQLite for local development, and boto3 as the AWS SDK integration layer.

> Important: bus/train/flight/hotel listings in this starter project are demonstration data. Real schedules, prices, seat inventory and ticket issuance require authorised travel-provider APIs. AWS does not provide travel inventory by itself.

## Week 1 milestone coverage

- Flask application and HTML template rendering.
- Registration, login, search, booking, booking summary and cancellation API routes retained from the existing backend.
- Frontend assets served by Flask from `static/`.
- Search modes include flights, hotels, transfers, buses and trains (demo inventory).
- Bus/train seat-selection interface backed by a demo seat-map endpoint: `GET /api/seats/<item_id>`.
- Hotel results include maximum-price and minimum-rating filters; provider-backed availability is not included.
- boto3 dependency and `backend/aws_service.py` provide an S3 integration helper. Configure a private bucket and IAM permissions before using it.

## Project structure

```text
TravelGo/
├── backend/
│   ├── app.py              # Flask application entry point
│   ├── server.py           # Existing API/business logic bridged into Flask
│   ├── database.py         # SQLite schema and data access
│   ├── aws_service.py      # boto3 S3 integration helper
│   │   ├── requirements.txt
│   └── requirements-deploy.txt
│   └── .env.example
├── templates/
│   └── index.html          # Jinja-compatible HTML template
├── static/
│   ├── styles.css
│   ├── app.js
│   ├── data.js
│   └── assets/
├── Dockerfile
└── README.md
```

## Run locally on Windows 11

Open Command Prompt in the extracted `traval-go` project folder, then run:

```bat
py -m venv .venv
.venv\Scripts\activate
py -m pip install -r backend\requirements.txt
py backend\app.py
```

Open `http://127.0.0.1:8000`. API health: `http://127.0.0.1:8000/api/health`. AWS configuration status: `http://127.0.0.1:8000/api/aws/status`.

## AWS setup notes

1. Create an AWS account or use the account provided by your college.
2. Choose the services required by your teacher (for example, S3 for private file storage and DynamoDB or RDS for a cloud database).
3. Create an IAM role with least-privilege permissions and attach it to the deployed compute service.
4. Set `AWS_REGION` and `TRAVELGO_S3_BUCKET` in the deployment environment.
5. Never place AWS access keys in Python files, HTML, JavaScript, ZIP uploads, or Git. Prefer an IAM role / AWS-managed secret mechanism.

## Deploy with Docker / AWS

```bash
docker build -t travelgo .
docker run --rm -p 8000:8000 -v travelgo_data:/app/data travelgo
```

For AWS deployment, use an appropriate service such as Elastic Beanstalk, App Runner, ECS, or EC2. Keep the SQLite volume persistent for a classroom demo; for multi-instance production deployment, migrate to RDS or DynamoDB.

## Current limitations to disclose in your project report

- Travel search results are sample data, not live provider inventory.
- Seat map is a demonstration map and does not reserve real seats.
- Payment is a project demonstration; do not collect or store real card details.
- AWS S3 helper is provided but bucket/IAM configuration and actual upload workflow remain deployment tasks.
- Existing API logic is preserved behind a Flask adapter for this milestone; refactoring it into native Flask blueprints is a useful later cleanup.
