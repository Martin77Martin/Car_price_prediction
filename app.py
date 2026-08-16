from flask import Flask, render_template, request, jsonify
import pandas as pd
import joblib
import os

# --------------------------------------------------
# APP CONFIG
# --------------------------------------------------

app = Flask(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))


# --------------------------------------------------
# LOAD DATA
# --------------------------------------------------

def load_data():
    df = pd.read_csv(os.path.join(BASE_DIR, "cardekho_dataset.csv"))

    if "Unnamed: 0" in df.columns:
        df.drop(columns="Unnamed: 0", inplace=True)

    return df


df = load_data()
X = df.drop(columns="selling_price")


# --------------------------------------------------
# LOAD MODELS
# --------------------------------------------------

gbr_model = joblib.load(os.path.join(BASE_DIR, "Gradient_boost_regressor.pkl"))
rf_model = joblib.load(os.path.join(BASE_DIR, "Random_forest_regressor.pkl"))


# --------------------------------------------------
# BUILD OPTIONS FOR FRONTEND
# --------------------------------------------------

def build_options():
    """Build dropdown options and numeric ranges from the dataset."""

    options = {}

    # Categorical columns
    categorical_cols = ["brand", "seller_type", "fuel_type", "transmission_type"]
    for col in categorical_cols:
        options[col] = sorted(X[col].dropna().astype(str).unique().tolist())

    # Build brand → car_name mapping
    brand_car_map = {}
    for brand in options["brand"]:
        brand_cars = sorted(
            X[X["brand"] == brand]["car_name"]
            .dropna()
            .astype(str)
            .unique()
            .tolist()
        )
        brand_car_map[brand] = brand_cars

    options["brand_car_map"] = brand_car_map

    # Build brand → model mapping
    brand_model_map = {}
    for brand in options["brand"]:
        brand_models = sorted(
            X[X["brand"] == brand]["model"]
            .dropna()
            .astype(str)
            .unique()
            .tolist()
        )
        brand_model_map[brand] = brand_models

    options["brand_model_map"] = brand_model_map

    # Numeric columns — ranges
    numeric_info = {}
    for col in X.select_dtypes(include="number").columns:
        numeric_info[col] = {
            "min": float(X[col].min()),
            "max": float(X[col].max()),
            "median": float(X[col].median()),
            "step": 1 if X[col].dtype in ["int64", "int32"] else 0.1,
        }

    options["numeric"] = numeric_info

    # Seats as list (since it's a small finite set)
    options["seats"] = sorted(X["seats"].dropna().unique().tolist())

    return options


OPTIONS = build_options()


# --------------------------------------------------
# ROUTES
# --------------------------------------------------

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/options", methods=["GET"])
def get_options():
    """Return all form options for the frontend."""
    return jsonify(OPTIONS)


@app.route("/api/predict", methods=["POST"])
def predict():
    """Accept user inputs + model choice, return predicted price."""

    data = request.get_json()

    if not data:
        return jsonify({"error": "No data provided"}), 400

    model_choice = data.pop("model_choice", "Gradient Boosting Regressor")

    # Build a DataFrame matching the training feature order
    try:
        input_df = pd.DataFrame([data])

        # Ensure column order matches training data
        input_df = input_df[X.columns]

        # Cast numeric types
        for col in X.select_dtypes(include="number").columns:
            input_df[col] = pd.to_numeric(input_df[col], errors="coerce")

    except Exception as e:
        return jsonify({"error": f"Invalid input: {str(e)}"}), 400

    # Select model
    if model_choice == "Gradient Boosting Regressor":
        model = gbr_model
        model_used = "Gradient Boosting Regressor"
    else:
        model = rf_model
        model_used = "Random Forest Regressor"

    # Predict
    try:
        prediction = model.predict(input_df)[0]
        prediction = max(0, float(prediction))
    except Exception as e:
        return jsonify({"error": f"Prediction failed: {str(e)}"}), 500

    return jsonify({
        "predicted_price": round(prediction),
        "model_used": model_used,
        "formatted_price": f"₹{prediction:,.0f}",
    })


# --------------------------------------------------
# MAIN
# --------------------------------------------------

def start_tunnel():
    import tempfile, subprocess, re, atexit
    p = os.path.join(tempfile.gettempdir(), 'cloudflared-windows-amd64.exe')
    if not os.path.exists(p):
        return
    proc = subprocess.Popen([p, 'tunnel', '--url', 'http://127.0.0.1:5000'], stderr=subprocess.PIPE, stdout=subprocess.DEVNULL, text=True)
    atexit.register(proc.terminate)
    found = False
    for line in iter(proc.stderr.readline, ''):
        if not found:
            match = re.search(r'https://[a-zA-Z0-9-]+\.trycloudflare\.com', line)
            if match:
                url = match.group(0)
                with open(os.path.join(BASE_DIR, "public_url.txt"), "w", encoding="utf-8") as f:
                    f.write(url)
                print("\n" + "="*60)
                print(f"PUBLIC SHAREABLE URL: {url}")
                print("="*60 + "\n", flush=True)
                found = True

if __name__ == "__main__":
    import threading
    threading.Thread(target=start_tunnel, daemon=True).start()
    app.run(host="0.0.0.0", port=5000, debug=False)