import sys
import os


sys.path.append(os.path.join(os.path.dirname(__file__), 'ml_service'))

from inference import model_instance

def main():
    test_image = r"d:\Downloads\Projects\DocuParse AI\training\Funsd\dataset\training_data\images\0000971160.png"
    print(f"Testing inference on: {test_image}")
    
    try:
        results = model_instance.predict(test_image)
        print("\n--- INFERENCE RESULTS ---")
        import json
        print(json.dumps(results, indent=2))
        print("-------------------------")
    except Exception as e:
        print(f"Error during inference: {e}")

if __name__ == "__main__":
    main()
