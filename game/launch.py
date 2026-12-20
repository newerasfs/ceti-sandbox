"""Start the standard static file server. No game code runs here."""
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

os.chdir(Path(__file__).resolve().parent)
def addresses():
    ips=set()
    try:
        # Select the route without sending a datagram.
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(('192.0.2.1', 9))
            ips.add(probe.getsockname()[0])
    except OSError:
        pass
    try:
        ips.update(socket.gethostbyname_ex(socket.gethostname())[2])
    except OSError:
        pass
    return sorted(ip for ip in ips if not ip.startswith(('127.', '0.')))

def launch():
    for _ in range(5):
        with socket.socket() as test:
            test.bind(('0.0.0.0', 0))
            port=test.getsockname()[1]
        server=subprocess.Popen([sys.executable,'-m','http.server',str(port),'--bind','0.0.0.0'],stderr=subprocess.DEVNULL)
        try:
            for _ in range(100):
                if server.poll() is not None:
                    break
                try:
                    with socket.create_connection(('127.0.0.1',port),timeout=.15):
                        pass
                except OSError:
                    time.sleep(.045)
                    continue
                url='http://127.0.0.1:%d/index.html'%port
                print('Игра запущена, не закрывайте это окно',flush=True)
                print('На компьютере —',url,flush=True)
                for ip in addresses() or ['<IP-компьютера>']:
                    print('На телефоне в той же сети Wi-Fi — http://%s:%d/index.html'%(ip,port),flush=True)
                print('В сети доступна только папка игры. Для остановки нажмите Ctrl+C.',flush=True)
                try:
                    if os.name=='nt':
                        os.startfile(url)
                    else:
                        subprocess.Popen(['open' if sys.platform=='darwin' else 'xdg-open',url])
                except OSError:
                    print('Откройте адрес в браузере вручную.')
                server.wait()
                return
        finally:
            if server.poll() is None:
                server.terminate()
                server.wait()
    sys.exit('Не удалось запустить локальный сервер. Проверьте сетевые разрешения.')
if __name__=='__main__':
    try:
        launch()
    except KeyboardInterrupt:
        pass
