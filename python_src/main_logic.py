import sys
import json

def greet(data):
    name = data.get('name', 'World')
    response = { 'success': True, 'message': f'Hello, {name}! Python이 인사합니다.' }
    print(json.dumps(response, ensure_ascii=False))

if __name__ == '__main__':
    try:
        request_json = sys.argv[1]
        request_data = json.loads(request_json)
        action = request_data.get('action')
        if action == 'greet':
            greet(request_data)
        else:
            print(json.dumps({'success': False, 'message': '알 수 없는 action입니다.'}))
    except Exception as e:
        print(json.dumps({'success': False, 'message': f'Python 스크립트 오류: {e}'}))