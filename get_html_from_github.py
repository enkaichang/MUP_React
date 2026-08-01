import os
from github import Github, Auth
from dotenv import load_dotenv

# Automatically load environment variables from .env file
load_dotenv()

def get_repo_instance():
    github_token = os.getenv("GITHUB_TOKEN")
    if not github_token:
        print("GITHUB_TOKEN not set in environment or .env file.")
        return None
    
    auth = Auth.Token(github_token)
    g = Github(auth=auth)
    return g.get_repo("enkaichang/2026.6.11_agents")

def download_latest_files(folders, ref="", base_path="mysite", allowed_extensions=None):
    repo = get_repo_instance()
    if not repo:
        print("Skipping download due to missing repo instance.")
        return

    candidate_refs = [ref]
    if ref.lower() not in [r.lower() for r in candidate_refs]:
        candidate_refs.append(ref.lower())

    for folder in folders:
        files = None
        used_ref = None
        
        for candidate in candidate_refs:
            try:
                files = repo.get_contents(folder, ref=candidate)
                used_ref = candidate
                break
            except Exception:
                continue

        if files is None:
            print(f"Error: Could not retrieve contents for folder '{folder}' with refs {candidate_refs}.")
            continue

        target_folder = os.path.join(base_path, folder) if base_path else folder
        if not os.path.exists(target_folder):
            os.makedirs(target_folder, exist_ok=True)

        for f in files:
            if f.type == "file":
                # Check extension if allowed_extensions is provided
                if allowed_extensions:
                    _, ext = os.path.splitext(f.name)
                    if ext not in allowed_extensions:
                        continue

                try:
                    file_content = f.decoded_content.decode("utf-8")
                    save_path = os.path.join(target_folder, f.name)
                    print(f"Downloaded: {f.path} -> {save_path} (ref: {used_ref})")

                    with open(save_path, "w", encoding="utf-8") as output_file:
                        output_file.write(file_content)
                except Exception as e:
                    print(f"Failed to process file {f.path}: {e}")

def download_lymetix_prediction(target_folder="mysite/static", repo_name="enkaichang/Lymetix_Ai"):
    github_token = os.getenv("GITHUB_TOKEN")
    if not github_token:
        print("GITHUB_TOKEN not set, using unauthenticated GitHub client.")
        g = Github()
    else:
        auth = Auth.Token(github_token)
        g = Github(auth=auth)
        
    try:
        repo = g.get_repo(repo_name)
        file_obj = repo.get_contents("result_data/latest_prediction.json")
        file_content = file_obj.decoded_content.decode("utf-8")
        if not os.path.exists(target_folder):
            os.makedirs(target_folder, exist_ok=True)
        save_path = os.path.join(target_folder, "latest_prediction.json")
        with open(save_path, "w", encoding="utf-8") as output_file:
            output_file.write(file_content)
        print(f"Downloaded Lymetix prediction -> {save_path}")
        return True
    except Exception as e:
        print(f"Failed to download Lymetix prediction from {repo_name}: {e}")
        return False

if __name__ == "__main__":
    # 如果要下載根目錄下的 .py 檔案，可以加入 "" 到資料夾列表，並設定 allowed_extensions
    # 例如：download_latest_files([''], allowed_extensions=['.py'])
    
    # 預設維持原本的行為：下載 templates 和 static 內的所有檔案
    download_latest_files(['templates', 'static'])
    download_lymetix_prediction()
    
    # 如果你也想順便下載根目錄的 .py 檔案，可以多呼叫一次：
    # download_latest_files([''], allowed_extensions=['.py'])

