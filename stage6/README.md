# Stage 6

Run the priority inbox tool:

```bash
pip install -r requirements.txt
python main.py --token "<your-bearer-token>"
```

You can override the API URL if needed:

```bash
python main.py --url "http://20.207.122.201/evaluation-service/notifications" --token "<your-bearer-token>"
```