"use client"
import * as React from 'react'
import {createBluetoothTransport,createControllerSession,type SessionState} from '@/lib/controller-runtime'
import {createEv3BluetoothTransport} from '@/lib/ev3-transport'

const initial:SessionState={
  viewMode:'edit',
  transport:'disconnected',
  program:'idle',
  message:'Не подключён',
  log:[],
  ports:[],
  sensorPorts:[],
  sensorPortsKnown:false,
  sensorDistances:{},
  sensorTypes:{},
  sensorTelemetry:{},
  protocol:null,
  variables:{},
  uploadProgress:null,
  hubName:null,
  needsManualHubProgram:false,
}
/** Сессия робота; транспорт зависит от хаба: SPIKE — Pybricks по BLE, EV3 — стоковая прошивка по Bluetooth SPP. */
export function useRobotSession(hub:string='spike'){
  const [state,setState]=React.useState(initial)
  const ref=React.useRef<ReturnType<typeof createControllerSession>|null>(null)
  React.useEffect(()=>{
    const session=createControllerSession(hub==='ev3'?createEv3BluetoothTransport():createBluetoothTransport());ref.current=session
    const unsubscribe=session.subscribe(setState)
    return ()=>{unsubscribe();if(ref.current===session)ref.current=null;void session.dispose()}
  },[hub])
  return {state,ref}
}
